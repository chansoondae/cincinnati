/* 신시내티 미술관전 — 오프라인 캐시 (서비스 워커)
 *
 * 전시장 안처럼 신호가 약하거나 해외에서 데이터가 없어도, 한 번 연 페이지와 본 작품 이미지는 다시 열리게 합니다.
 *  - 페이지(HTML):               네트워크 먼저 → 실패하면 저장해 둔 것
 *  - /_next/static (JS·CSS·글꼴): 저장해 둔 것 먼저 (파일 이름에 해시가 있어 바뀌지 않음). 84점 해설 텍스트도 여기 들어 있음
 *  - 작품 이미지·안내도:          저장해 둔 것을 바로 보여 주고, 뒤에서 새로 받아 갱신
 *  - 설정 > 오프라인 ‘전체 저장하기’는 앱이 84점 이미지를 요청하고, 여기서 가로채 저장함 (app/Settings.tsx)
 *
 * 보관 기간: 저장(또는 갱신)한 지 MAX_AGE(7일)가 지난 항목은 쓰지 않고 지움.
 *   캐시 저장소는 저장 시각을 기록하지 않으므로, 저장할 때 응답 머리글(x-cin-cached-at)에 시각을 붙여 둠.
 * 캐시 구조를 바꾸면 VERSION을 올리세요. 이전 캐시는 자동으로 지워집니다.
 */
const VERSION = "v1";
const PAGES = `cin-pages-${VERSION}`;
const ASSETS = `cin-assets-${VERSION}`;
const MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7일 — app/Settings.tsx의 OFFLINE_MAX_AGE와 같게
const STAMP = "x-cin-cached-at"; // app/Settings.tsx의 OFFLINE_STAMP와 같게
const PRECACHE = ["/", "/img/poster.jpg", "/img/1st_floor.jpg", "/img/2nd_floor.jpg"];

/** 저장 시각을 붙인 사본을 만들어 캐시에 넣음 */
async function put(cache, request, res) {
  if (!res || !res.ok || res.type === "opaque") return;
  const headers = new Headers(res.headers);
  headers.set(STAMP, String(Date.now()));
  const body = await res.clone().blob();
  await cache.put(request, new Response(body, { status: res.status, statusText: res.statusText, headers }));
}

const isFresh = (res) => Date.now() - Number(res.headers.get(STAMP) || 0) < MAX_AGE;

/** 캐시에서 꺼내되, 보관 기간이 지났으면 지우고 없는 것으로 취급 */
async function match(cache, request, opts) {
  const hit = await cache.match(request, opts);
  if (!hit) return undefined;
  if (isFresh(hit)) return hit;
  await cache.delete(request, opts);
  return undefined;
}

/** 만료 항목 한꺼번에 정리 (최대 1시간에 한 번) */
let lastSweep = 0;
async function sweep() {
  if (Date.now() - lastSweep < 60 * 60 * 1000) return;
  lastSweep = Date.now();
  for (const name of [PAGES, ASSETS]) {
    const cache = await caches.open(name);
    for (const req of await cache.keys()) {
      const res = await cache.match(req);
      if (!res || !isFresh(res)) await cache.delete(req);
    }
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const pages = await caches.open(PAGES);
      const assets = await caches.open(ASSETS);
      // 하나가 실패해도 설치는 계속되도록 하나씩
      await Promise.all(
        PRECACHE.map((url) =>
          fetch(url)
            .then((res) => put(url === "/" ? pages : assets, url, res))
            .catch(() => {}),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, ASSETS]);
      for (const key of await caches.keys()) if (key.startsWith("cin-") && !keep.has(key)) await caches.delete(key);
      await self.clients.claim();
      await sweep();
    })(),
  );
});

/** 네트워크 먼저, 실패하면 캐시 (페이지). 페이지가 하나뿐이라 저장된 첫 화면으로 대신함 */
async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(request);
    await put(cache, request, res);
    return res;
  } catch {
    return (await match(cache, request, { ignoreSearch: true })) || (await match(cache, "/")) || Response.error();
  }
}

/** 캐시 먼저, 없으면 네트워크 (바뀌지 않는 파일) */
async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const hit = await match(cache, request);
  if (hit) return hit;
  const res = await fetch(request);
  await put(cache, request, res);
  return res;
}

/** 캐시를 바로 주고 뒤에서 갱신 (이미지 등) — 갱신될 때 저장 시각도 새로 붙음 */
async function staleWhileRevalidate(event) {
  const cache = await caches.open(ASSETS);
  const hit = await match(cache, event.request);
  const fresh = fetch(event.request)
    .then(async (res) => {
      await put(cache, event.request, res);
      return res;
    })
    .catch(() => hit || Response.error());
  if (hit) {
    event.waitUntil(fresh);
    return hit;
  }
  return fresh;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // 외부 요청은 건드리지 않음

  if (request.mode === "navigate") {
    event.waitUntil(sweep());
    return event.respondWith(networkFirst(request));
  }
  if (url.pathname.startsWith("/_next/static/")) return event.respondWith(cacheFirst(request));
  if (/^\/(works|img)\//.test(url.pathname) || /\.(png|jpe?g|webp|svg|ico|woff2?)$/.test(url.pathname))
    return event.respondWith(staleWhileRevalidate(event));
});
