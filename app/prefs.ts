/** 설정(듣기 속도 · 이어 듣기 · 글자 크기) — 기기에 기억 */

export const RATES = [0.8, 1, 1.2, 1.4] as const;
export type FontSize = "m" | "l" | "xl";
export type Prefs = { rate: number; autoNext: boolean; font: FontSize };

export const DEFAULT_PREFS: Prefs = { rate: 1, autoNext: false, font: "m" };

const KEY = { rate: "docent-rate", auto: "cin-auto", font: "cin-font" };

export function loadPrefs(): Prefs {
  try {
    const r = Number(localStorage.getItem(KEY.rate));
    const f = localStorage.getItem(KEY.font);
    return {
      rate: (RATES as readonly number[]).includes(r) ? r : 1,
      autoNext: localStorage.getItem(KEY.auto) === "1",
      font: f === "l" || f === "xl" ? f : "m",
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
  } catch {}
}

/** 글자 크기는 html[data-font]로 적용 (layout.tsx의 첫 화면 스크립트도 같은 키를 읽음) */
export function applyFont(font: FontSize) {
  if (font === "m") delete document.documentElement.dataset.font;
  else document.documentElement.dataset.font = font;
}
