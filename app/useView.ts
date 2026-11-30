"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** 화면에 열린 창을 주소(#…)와 함께 관리 → 휴대폰 ‘뒤로’로 창이 닫히고, 작품 주소를 공유·새로고침할 수 있음
 *   #61           61번 작품 창
 *   #61-settings  61번 작품 창 위에 설정
 *   #61-zoom      61번 작품 크게 보기
 *   #settings     목록 위에 설정
 *   #map          층별 안내도
 *  창을 열면 기록을 하나 쌓고(push), 이전·다음 작품은 기록을 바꿔치기(replace), 닫으면 ‘뒤로’와 같음 */

export type Layer = "settings" | "zoom" | "map";
export type View = { no: number | null; layer: Layer | null };

const EMPTY: View = { no: null, layer: null };
const MAX = 84;

export function parseHash(h: string): View {
  if (h === "#map") return { no: null, layer: "map" };
  if (h === "#settings") return { no: null, layer: "settings" };
  const m = h.match(/^#(\d{1,2})(?:-(settings|zoom))?$/);
  if (m) {
    const no = Number(m[1]);
    if (no >= 1 && no <= MAX) return { no, layer: (m[2] as Layer | undefined) ?? null };
  }
  return EMPTY;
}

export function toHash(v: View) {
  if (v.no) return `#${v.no}${v.layer ? `-${v.layer}` : ""}`;
  return v.layer ? `#${v.layer}` : "";
}

const urlOf = (v: View) => `${location.pathname}${location.search}${toHash(v)}`;

export function useView() {
  const [view, setView] = useState<View>(EMPTY);
  const viewRef = useRef(view);
  viewRef.current = view;
  /** 이 페이지에서 쌓은 기록 수: 0이면 ‘뒤로’ 대신 주소만 바꿈 (공유 링크로 바로 들어온 경우 등) */
  const depth = useRef(0);

  useEffect(() => {
    setView(parseHash(location.hash));
    const onPop = () => {
      depth.current = Math.max(0, depth.current - 1);
      setView(parseHash(location.hash));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /** 새 창 열기 (기록 쌓기) */
  const open = useCallback((v: View) => {
    history.pushState(null, "", urlOf(v));
    depth.current++;
    setView(v);
  }, []);

  /** 지금 창 안에서 바꾸기 (이전·다음 작품) */
  const replace = useCallback((v: View) => {
    history.replaceState(null, "", urlOf(v));
    setView(v);
  }, []);

  /** 맨 위 창 닫기 = ‘뒤로’. 쌓은 기록이 없으면 한 단계 위 상태로 주소만 바꿈 */
  const close = useCallback(() => {
    if (depth.current > 0) return history.back(); // popstate에서 화면이 바뀜
    const v = viewRef.current;
    const parent: View = v.no && v.layer ? { no: v.no, layer: null } : EMPTY;
    history.replaceState(null, "", urlOf(parent));
    setView(parent);
  }, []);

  return { view, open, replace, close };
}
