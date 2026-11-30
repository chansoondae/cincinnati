"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalIcon, browserName, openLabel, type BrowserEnv } from "./OpenInBrowser";
import { RATES, type FontSize, type Prefs, type Theme } from "./prefs";
import { useFocusTrap } from "./useFocusTrap";

type Props = {
  prefs: Prefs;
  onChange: (p: Prefs) => void;
  /** 작품 번호 → 이미지 주소 */
  images: Record<number, string>;
  /** 기능이 모자란 브라우저면 ‘Safari/Chrome으로 열기’ 버튼을 함께 보여 줌 */
  env: BrowserEnv | null;
  onBrowser: () => void;
  onClose: () => void;
};

/** 설정 바텀시트: 듣기(속도·이어 듣기) · 화면(글자 크기) · 오프라인(전체 이미지 저장).
 *  머리는 고정되고 내용만 스크롤. 머리를 아래로 끌면 닫힘 */
export default function Settings({ prefs, onChange, images, env, onBrowser, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useFocusTrap(panel);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  const [dy, setDy] = useState(0);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // 뒤에 열린 작품 창이 ESC·←→를 받지 않도록 먼저 가로챔
    const onKey = (e: KeyboardEvent) => {
      if (!["Escape", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.stopPropagation();
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
      opener?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  const dragHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest("button")) return;
      drag.current = { y: e.clientY, dy: 0 };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!drag.current) return;
      drag.current.dy = Math.max(0, e.clientY - drag.current.y);
      setDy(drag.current.dy);
    },
    onPointerUp: () => {
      const d = drag.current?.dy ?? 0;
      drag.current = null;
      if (d > 90) onClose();
      else setDy(0);
    },
    onPointerCancel: () => {
      drag.current = null;
      setDy(0);
    },
  };

  const set = (patch: Partial<Prefs>) => onChange({ ...prefs, ...patch });

  return (
    <div className="bs-wrap" role="dialog" aria-modal="true" aria-label="설정">
      <div className="bs-backdrop" onClick={onClose} />
      <div className="bs" ref={panel} data-drag={dy > 0 || undefined} style={dy ? { transform: `translateY(${dy}px)` } : undefined}>
        <div className="bs-top" {...dragHandlers}>
          <div className="bs-grip" aria-hidden />
          <div className="bs-hd">
            <h2>설정</h2>
            <button ref={closeRef} className="bs-x" onClick={onClose} aria-label="닫기">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        <div className="bs-body">
          <p className="bs-sec">듣기</p>
          <div className="bs-row">
            <div className="bs-label">
              <b>읽기 속도</b>
              <span>도슨트를 읽는 빠르기. 듣는 중에 바꾸면 읽던 문장부터 새 속도로 이어 읽어요.</span>
            </div>
            <div className="seg seg-rate" role="radiogroup" aria-label="읽기 속도">
              {RATES.map((r) => (
                <button key={r} role="radio" aria-checked={prefs.rate === r} onClick={() => set({ rate: r })}>
                  {r.toFixed(1)}×
                </button>
              ))}
            </div>
          </div>
          <label className="bs-row bs-switch">
            <div className="bs-label">
              <b>다음 작품 이어 듣기</b>
              <span>한 작품의 해설이 끝나면 다음 작품으로 넘어가 이어서 들려줍니다.</span>
            </div>
            <input type="checkbox" role="switch" checked={prefs.autoNext} onChange={(e) => set({ autoNext: e.target.checked })} />
            <i aria-hidden />
          </label>

          <p className="bs-sec">화면</p>
          <div className="bs-row">
            <div className="bs-label">
              <b>화면 모드</b>
              <span>어두운 전시실에서는 ‘어둡게’가 눈이 편합니다.</span>
            </div>
            <div className="seg" role="radiogroup" aria-label="화면 모드">
              {(
                [
                  ["system", "기기 설정"],
                  ["light", "밝게"],
                  ["dark", "어둡게"],
                ] as [Theme, string][]
              ).map(([v, label]) => (
                <button key={v} role="radio" aria-checked={prefs.theme === v} onClick={() => set({ theme: v })}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="bs-row">
            <div className="bs-label">
              <b>글자 크기</b>
              <span>도슨트 해설과 작품 정보의 글자를 키웁니다.</span>
            </div>
            <div className="seg seg-font" role="radiogroup" aria-label="글자 크기">
              {(
                [
                  ["m", "보통"],
                  ["l", "크게"],
                  ["xl", "아주 크게"],
                ] as [FontSize, string][]
              ).map(([v, label]) => (
                <button key={v} role="radio" aria-checked={prefs.font === v} onClick={() => set({ font: v })}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <p className="bs-sec">오프라인</p>
          <OfflineSave images={images} env={env} onBrowser={onBrowser} />
        </div>
      </div>
    </div>
  );
}

/* ───────── 설정 > 오프라인: 84점 작품 이미지를 한꺼번에 받아 오프라인 캐시(public/sw.js)에 저장 ─────────
   앱이 이미지를 요청하면 서비스 워커가 가로채 저장하고 보관 기간 규칙도 그대로 적용됨.
   버튼 하나가 상태에 따라 바뀜: 저장하기(테두리) → 저장 중(초록이 차오름) → 저장됨(초록 카드 + 보관 기한) */
const OFFLINE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // public/sw.js의 MAX_AGE와 같게
const OFFLINE_STAMP = "x-cin-cached-at"; // public/sw.js의 STAMP와 같게
const EXTRA = ["/img/poster.jpg", "/img/1st_floor.jpg", "/img/2nd_floor.jpg"];

function useSwReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("caches" in window)) return;
    const check = () => setReady(!!navigator.serviceWorker.controller);
    check();
    navigator.serviceWorker.addEventListener("controllerchange", check);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", check);
  }, []);
  return ready;
}

function OfflineSave({ images, env, onBrowser }: { images: Record<number, string>; env: BrowserEnv | null; onBrowser: () => void }) {
  const urls = useMemo(() => Object.values(images), [images]);
  const [saved, setSaved] = useState<number | null>(null); // 지금 저장된 작품 이미지 수
  const [oldest, setOldest] = useState<number | null>(null); // 저장된 것 중 가장 오래된 저장 시각 → 보관 기한
  const [busy, setBusy] = useState<number | null>(null); // 저장 중 진행 수
  const [failed, setFailed] = useState(false);
  const ready = useSwReady();

  /** 아직 보관 기간 안에 있는 저장본만 */
  const freshAt = async (cache: Cache, u: string) => {
    const r = await cache.match(u);
    if (!r) return null;
    const at = Number(r.headers.get(OFFLINE_STAMP) || 0);
    return Date.now() - at < OFFLINE_MAX_AGE ? at : null;
  };
  const openCache = async () => {
    const name = (await caches.keys()).filter((k) => k.startsWith("cin-assets-")).sort().pop();
    return name ? caches.open(name) : null;
  };

  const count = useCallback(async () => {
    if (!("caches" in window)) return;
    const cache = await openCache();
    if (!cache) return setSaved(0);
    let n = 0;
    let min = Infinity;
    for (const u of urls) {
      const at = await freshAt(cache, u);
      if (at === null) continue;
      n++;
      min = Math.min(min, at);
    }
    setSaved(n);
    setOldest(n ? min : null);
  }, [urls]);
  useEffect(() => {
    count();
  }, [count, ready]);

  const run = async () => {
    setFailed(false);
    setBusy(0);
    // 화면을 그리는 파일(스크립트·스타일·글꼴)과 첫 화면도 함께 받아 둠 → 오프라인에서 새로 열어도 동작
    const app = [
      "/",
      ...performance
        .getEntriesByType("resource")
        .map((e) => new URL(e.name))
        .filter((u) => u.origin === location.origin && u.pathname.startsWith("/_next/static/"))
        .map((u) => u.pathname),
    ];
    await Promise.all(
      [...new Set(app), ...EXTRA].map((u) =>
        fetch(u)
          .then((r) => r.blob())
          .catch(() => {}),
      ),
    );
    // 이미 저장된 작품 이미지는 건너뜀 (데이터 절약)
    const cache = await openCache();
    const queue: string[] = [];
    for (const u of urls) if (!cache || (await freshAt(cache, u)) === null) queue.push(u);
    let done = urls.length - queue.length;
    let bad = 0;
    setBusy(done);
    // 4개씩 나눠 받기
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let u = queue.shift(); u; u = queue.shift()) {
          try {
            const res = await fetch(u, { cache: "no-store" });
            if (!res.ok) bad++;
            else await res.blob(); // 끝까지 받아야 서비스 워커가 저장을 마침
          } catch {
            bad++;
          }
          setBusy(++done);
        }
      }),
    );
    // 서비스 워커가 저장을 마칠 시간을 조금 둔 뒤 다시 셈
    await new Promise((r) => setTimeout(r, 400));
    setBusy(null);
    setFailed(bad > 0);
    await count();
  };

  const all = urls.length;
  const complete = saved !== null && saved >= all;
  const partial = saved !== null && saved > 0 && !complete;
  const until =
    oldest !== null
      ? new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "numeric" }).format(new Date(oldest + OFFLINE_MAX_AGE))
      : null;
  const info = (text: string) => (
    <p>
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <circle cx="10" cy="10" r="8" />
        <path d="M10 9v5" />
        <circle cx="10" cy="6.2" r=".4" fill="currentColor" />
      </svg>
      <span>{text}</span>
    </p>
  );

  return (
    <div className="bs-row" style={{ borderBottom: 0 }}>
      <div className="bs-label">
        <b>전체 작품 이미지 미리 저장</b>
        <span>
          와이파이에서 한 번 받아 두면 신호가 약한 전시실이나 데이터가 없는 곳에서도 {all}점을 모두 볼 수 있어요. 해설 글은 함께
          저장됩니다. 저장한 뒤 7일 동안 보관해요.
        </span>
      </div>
      {!ready ? (
        <div className="off-alt" role="note">
          {env && !env.canOffline ? (
            <>
              {info(`지금 브라우저에서는 저장할 수 없어요. ${browserName(env)}에서 열면 저장할 수 있어요.`)}
              <button className="off-alt-btn" onClick={onBrowser}>
                {openLabel(browserName(env))}
                <ExternalIcon />
              </button>
            </>
          ) : (
            info("이 브라우저에서는 아직 오프라인 저장을 쓸 수 없어요. 페이지를 한 번 새로 고치면 쓸 수 있을 수 있습니다.")
          )}
        </div>
      ) : complete && busy === null ? (
        <div className="off-done" role="status">
          <span className="off-ic" aria-hidden>
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 10.5 8.5 14 15 6.5" />
            </svg>
          </span>
          <span className="off-txt">
            <b>{all}점 모두 저장됨</b>
            {until && <small>{until}까지 보관돼요</small>}
          </span>
        </div>
      ) : (
        <>
          <button className="off-go" onClick={run} disabled={busy !== null} data-busy={busy !== null || undefined} aria-live="polite">
            {busy !== null && <i className="off-fill" style={{ width: `${(busy / all) * 100}%` }} aria-hidden />}
            <span className="off-ic" aria-hidden>
              {busy !== null ? (
                <svg className="off-spin" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                  <path d="M10 3a7 7 0 1 1-7 7" />
                </svg>
              ) : failed ? (
                <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3.2h-3.2" />
                </svg>
              ) : (
                <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 3.5v9M6 8.8l4 4 4-4M4 16h12" />
                </svg>
              )}
            </span>
            <b>{busy !== null ? "저장 중" : failed ? "다시 시도" : "전체 저장하기"}</b>
            <small>{busy !== null ? `${busy} / ${all}` : partial ? `${all - saved!}점 남음` : "약 6MB"}</small>
          </button>
          {failed && busy === null && <p className="off-note">일부를 받지 못했어요. 신호가 좋은 곳에서 다시 시도해 주세요.</p>}
        </>
      )}
    </div>
  );
}

/* 톱니바퀴 (Lucide ‘settings’ 아이콘, ISC 라이선스) */
export const GearIcon = ({ size = 20 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
