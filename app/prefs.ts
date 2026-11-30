/** 설정(듣기 속도 · 이어 듣기 · 화면 모드 · 글자 크기) — 기기에 기억 */

export const RATES = [0.8, 1, 1.2, 1.4] as const;
export type FontSize = "m" | "l" | "xl";
export type Theme = "system" | "light" | "dark";
export type Prefs = { rate: number; autoNext: boolean; font: FontSize; theme: Theme };

export const DEFAULT_PREFS: Prefs = { rate: 1, autoNext: false, font: "m", theme: "system" };

const KEY = { rate: "docent-rate", auto: "cin-auto", font: "cin-font", theme: "cin-theme" };

export function loadPrefs(): Prefs {
  try {
    const r = Number(localStorage.getItem(KEY.rate));
    const f = localStorage.getItem(KEY.font);
    const t = localStorage.getItem(KEY.theme);
    return {
      rate: (RATES as readonly number[]).includes(r) ? r : 1,
      autoNext: localStorage.getItem(KEY.auto) === "1",
      font: f === "l" || f === "xl" ? f : "m",
      theme: t === "light" || t === "dark" ? t : "system",
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(KEY.rate, String(p.rate));
    localStorage.setItem(KEY.auto, p.autoNext ? "1" : "0");
    localStorage.setItem(KEY.font, p.font);
    localStorage.setItem(KEY.theme, p.theme);
  } catch {}
}

/** 글자 크기는 html[data-font]로 적용 (layout.tsx의 첫 화면 스크립트도 같은 키를 읽음) */
export function applyFont(font: FontSize) {
  if (font === "m") delete document.documentElement.dataset.font;
  else document.documentElement.dataset.font = font;
}

/** 화면 모드는 html[data-theme]로 적용. ‘기기 설정’이면 기기가 바뀔 때 따라감 (정리 함수를 돌려줌).
 *  layout.tsx의 첫 화면 스크립트가 같은 규칙으로 먼저 적용해 깜빡임이 없음 */
export function applyTheme(theme: Theme): () => void {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const set = () => {
    const dark = theme === "dark" || (theme === "system" && mq.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  };
  set();
  if (theme !== "system") return () => {};
  mq.addEventListener("change", set);
  return () => mq.removeEventListener("change", set);
}
