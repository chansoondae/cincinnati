"use client";

import { useEffect, useRef, useState } from "react";
import { useFocusTrap } from "./useFocusTrap";

/** 앱 안의 브라우저(카카오톡·인스타그램·네이버 등)처럼 작품 이미지 미리 저장이나 음성 해설이 안 되는 브라우저로 열었을 때
 *  기본 브라우저(아이폰 Safari · 안드로이드 Chrome)로 옮길지, 그대로 볼지 고르는 가운데 창.
 *  권하는 길은 큰 버튼 하나, 그대로 보기는 글자 버튼. (modernart 도슨트와 같은 방식) */

export type BrowserEnv = {
  os: "ios" | "android";
  /** 앱 안 브라우저 이름 (알 수 없는 앱이면 "app") */
  app: string | null;
  canOffline: boolean;
  canSpeak: boolean;
};

const APPS: [RegExp, string][] = [
  [/KAKAOTALK/i, "카카오톡"],
  [/NAVER\(inapp/i, "네이버"],
  [/Instagram/i, "인스타그램"],
  [/FBAN|FBAV|FB_IAB|FBIOS/, "페이스북"],
  [/\bLine\//i, "라인"],
  [/DaumApps/i, "다음"],
  [/BAND\//, "밴드"],
  [/everytimeApp/i, "에브리타임"],
  [/musical_ly|BytedanceWebview|TikTok/i, "틱톡"],
  [/Twitter/i, "X"],
  [/Threads/i, "스레드"],
];

/** 휴대폰에서 작품 이미지 미리 저장이나 음성 해설이 안 되는 브라우저면 그 정보를, 아니면 null */
export function detectBrowser(): BrowserEnv | null {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  if (!ios && !android) return null;
  // 홈 화면에 추가해 연 경우는 그대로 둠
  const standalone = (navigator as { standalone?: boolean }).standalone || matchMedia("(display-mode: standalone)").matches;
  if (standalone) return null;
  const canOffline = "serviceWorker" in navigator && "caches" in window;
  const canSpeak = "speechSynthesis" in window;
  // 다 되는 브라우저면 앱 안이어도 묻지 않음
  if (canOffline && canSpeak) return null;
  let app = APPS.find(([re]) => re.test(ua))?.[1] ?? null;
  // 이름을 모르는 앱 안 브라우저: 안드로이드 WebView는 "; wv)", 아이폰은 Safari 표시가 없음
  if (!app && ((android && /; wv\)/.test(ua)) || (ios && !/Safari\//.test(ua)))) app = "app";
  return { os: ios ? "ios" : "android", app, canOffline, canSpeak };
}

/** 기본 브라우저로 열기 시도. 앱이 막으면 아무 일도 일어나지 않음 → 호출한 쪽에서 안내를 띄움 */
export function openExternal(env: BrowserEnv) {
  const u = new URL(location.href);
  u.hash = "";
  const url = u.toString();
  if (env.app === "카카오톡") {
    location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
  } else if (env.app === "라인") {
    u.searchParams.set("openExternalBrowser", "1");
    location.href = u.toString();
  } else if (env.os === "android") {
    const rest = url.replace(/^https?:\/\//, "");
    location.href = `intent://${rest}#Intent;scheme=https;package=com.android.chrome;end`;
  } else {
    // iOS 17 이상 Safari가 받는 주소 형식
    location.href = url.replace(/^https?:\/\//, "x-safari-https://");
  }
}

export function browserName(env: BrowserEnv) {
  return env.os === "ios" ? "Safari" : "Chrome";
}

export const openLabel = (b: string) => (b === "Chrome" ? "Chrome으로 열기" : `${b}로 열기`);

export default function OpenInBrowser({ env, onClose }: { env: BrowserEnv; onClose: () => void }) {
  const b = browserName(env);
  const [help, setHelp] = useState(false);
  const [copied, setCopied] = useState(false);
  const primary = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useFocusTrap(panel);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    primary.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      clearTimeout(timer.current);
    };
  }, [onClose]);

  const open = () => {
    // 다른 앱으로 넘어가면 화면이 가려짐 → 잠시 뒤에도 그대로 보이면 직접 여는 방법 안내
    clearTimeout(timer.current);
    timer.current = setTimeout(() => document.visibilityState === "visible" && setHelp(true), 1200);
    openExternal(env);
  };
  const copy = async () => {
    const u = new URL(location.href);
    u.hash = "";
    try {
      await navigator.clipboard.writeText(u.toString());
      setCopied(true);
    } catch {
      window.prompt("주소 복사해서 직접 열기", u.toString());
    }
  };

  const appName = env.app && env.app !== "app" ? env.app : null;
  const desc = appName
    ? `지금은 ${appName} 안의 브라우저라 일부 기능을 쓸 수 없어요.`
    : env.app
      ? "지금은 앱 안의 브라우저라 일부 기능을 쓸 수 없어요."
      : "지금 브라우저에서는 일부 기능을 쓸 수 없어요.";
  const hereLabel = appName ?? (env.app ? "앱 안" : "지금 브라우저");
  const rows: [string, string, boolean][] = [
    ["작품 이미지 미리 저장", "신호가 약한 전시실에서도 끊김 없이", env.canOffline],
    ["음성 도슨트", "해설을 소리로 듣기", env.canSpeak],
  ];
  const steps =
    env.os === "ios"
      ? ["화면의 ⋯ 또는 공유 버튼을 누르세요.", "‘Safari로 열기’나 ‘기본 브라우저로 열기’를 고르세요."]
      : ["오른쪽 위 ⋮ 메뉴를 누르세요.", "‘다른 브라우저로 열기’나 ‘Chrome으로 열기’를 고르세요."];

  return (
    <div className="ob-wrap">
      <div className="ob-backdrop" onClick={onClose} aria-hidden />
      <div className="ob" ref={panel} role="dialog" aria-modal="true" aria-labelledby="ob-title" aria-describedby="ob-desc">
        {/* 지금 있는 곳 → 옮겨 갈 브라우저 */}
        <div className="ob-flow" aria-hidden>
          <span className="ob-node">
            <i>
              <AppIcon />
            </i>
            <small>{hereLabel}</small>
          </span>
          <span className="ob-arrow">
            <svg viewBox="0 0 64 12" width="64" height="12">
              <path className="ob-dash" d="M2 6H56" />
              <path d="M52 1.5 58 6 52 10.5" />
            </svg>
          </span>
          <span className="ob-node ob-to">
            <i>{env.os === "ios" ? <CompassIcon /> : <GlobeIcon />}</i>
            <small>{b}</small>
          </span>
        </div>

        <h2 id="ob-title">{b}에서 보는 걸 추천해요</h2>
        <p id="ob-desc" className="ob-desc">
          {desc}
        </p>

        {/* 무엇이 되고 안 되는지: 지금 / Safari */}
        <table className="ob-cmp">
          <thead>
            <tr>
              <td />
              <th scope="col">지금</th>
              <th scope="col" className="ob-to">
                {b}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, sub, ok]) => (
              <tr key={name}>
                <th scope="row">
                  <b>{name}</b>
                  <small>{sub}</small>
                </th>
                <td>
                  <Mark ok={ok} label={ok ? "돼요" : "안 돼요"} />
                </td>
                <td className="ob-to">
                  <Mark ok label="돼요" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <button ref={primary} className="ob-main" onClick={open}>
          {openLabel(b)}
          <ExternalIcon />
        </button>

        {help && (
          <div className="ob-help" role="status">
            <b>자동으로 열리지 않았나요?</b>
            <ol>
              {steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <button className="ob-copy" onClick={copy} data-done={copied || undefined}>
              {copied ? "✓ 복사했어요. 브라우저 주소창에 붙여 넣으세요." : "주소 복사해서 직접 열기"}
            </button>
          </div>
        )}

        <button className="ob-stay" onClick={onClose}>
          괜찮아요, 이대로 볼게요
        </button>
      </div>
    </div>
  );
}

function Mark({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className="ob-mark" data-ok={ok} role="img" aria-label={label}>
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden>
        {ok ? <path d="M5 10.5 8.5 14 15 6.5" /> : <path d="M6.5 6.5l7 7M13.5 6.5l-7 7" />}
      </svg>
    </span>
  );
}

/* 아이콘: 특정 앱·브라우저 로고 대신 일반 기호 (앱 화면 · 나침반 · 지구) */
function AppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M4 7.5h16" />
      <circle cx="7" cy="5.3" r=".2" fill="currentColor" />
    </svg>
  );
}
function CompassIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M15.8 8.2 13.4 13.4 8.2 15.8 10.6 10.6Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
function GlobeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M2.5 12h19M12 2.5c2.6 2.6 3.9 5.8 3.9 9.5s-1.3 6.9-3.9 9.5c-2.6-2.6-3.9-5.8-3.9-9.5s1.3-6.9 3.9-9.5Z" />
    </svg>
  );
}
export function ExternalIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16h9a1.5 1.5 0 0 0 1.5-1.5V12M11 4h5v5M16 4l-7 7" />
    </svg>
  );
}
