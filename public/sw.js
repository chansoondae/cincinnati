/* 사이트 이전: https://artdocent.co.kr/cincinnati-2026
 *
 * 예전 오프라인 캐시 서비스 워커를 대신합니다. 이미 설치된 기기에서
 * 저장해 둔 캐시를 지우고, 스스로 등록을 해제한 뒤 열려 있는 창을 새 주소로 보냅니다.
 * (vercel.json의 리디렉션에서 /sw.js만 빼 둔 이유 — 서비스 워커 파일은 리디렉션되면 갱신되지 않음)
 */
const TARGET = "https://artdocent.co.kr/cincinnati-2026";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith("cin-")) await caches.delete(key);
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: "window" });
      for (const client of clients) client.navigate(TARGET).catch(() => {});
    })(),
  );
});
