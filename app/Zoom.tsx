"use client";

import { useEffect, useRef, useState } from "react";

type Props = { src: string; alt: string; title: string; sub: string; onClose: () => void };

const MAX_SCALE = 5;
type T = { s: number; x: number; y: number };

/** 작품 크게 보기: 두 손가락으로 확대·이동, 두 번 탭하면 2.5배 ↔ 원래대로, 마우스 휠 확대.
 *  확대하지 않은 상태에서 그림 바깥을 누르거나 ✕ · ESC · 휴대폰 ‘뒤로’로 닫힘 */
export default function Zoom({ src, alt, title, sub, onClose }: Props) {
  const [t, setT] = useState<T>({ s: 1, x: 0, y: 0 });
  const tRef = useRef(t);
  tRef.current = t;
  const stage = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ t: T; d: number; mx: number; my: number; moved: boolean } | null>(null);
  const lastTap = useRef<{ at: number; x: number; y: number }>({ at: 0, x: 0, y: 0 });
  const [hint, setHint] = useState(true);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    // 뒤에 열린 작품 창이 ESC·←→를 받지 않도록 먼저 가로챔
    const onKey = (e: KeyboardEvent) => {
      if (!["Escape", "ArrowLeft", "ArrowRight", "Tab"].includes(e.key)) return;
      e.stopPropagation();
      if (e.key === "Tab") e.preventDefault(); // 초점은 닫기 버튼에 머묾
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey, true);
    const id = setTimeout(() => setHint(false), 2600);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      clearTimeout(id);
      opener?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  /** 화면 좌표 → 확대 기준(그림 가운데) */
  const center = () => {
    const r = stage.current!.getBoundingClientRect();
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  };

  /** 그림이 화면 밖으로 날아가지 않도록 이동 범위를 제한 */
  const clamp = (n: T): T => {
    const s = Math.min(MAX_SCALE, Math.max(1, n.s));
    if (s <= 1.01) return { s: 1, x: 0, y: 0 };
    const w = img.current?.offsetWidth ?? 0;
    const h = img.current?.offsetHeight ?? 0;
    const r = stage.current!.getBoundingClientRect();
    const mx = Math.max(0, (w * s - r.width) / 2) + 40;
    const my = Math.max(0, (h * s - r.height) / 2) + 40;
    return { s, x: Math.max(-mx, Math.min(mx, n.x)), y: Math.max(-my, Math.min(my, n.y)) };
  };

  /** (px,py) 지점이 그대로 있도록 배율을 s로 바꿈 */
  const zoomAt = (base: T, s: number, px: number, py: number): T => {
    const { cx, cy } = center();
    const ux = (px - cx - base.x) / base.s;
    const uy = (py - cy - base.y) / base.s;
    return { s, x: px - cx - s * ux, y: py - cy - s * uy };
  };

  const begin = () => {
    const p = [...pts.current.values()];
    const mx = p.reduce((a, b) => a + b.x, 0) / p.length;
    const my = p.reduce((a, b) => a + b.y, 0) / p.length;
    const d = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
    gesture.current = { t: tRef.current, d, mx, my, moved: gesture.current?.moved ?? false };
  };

  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 1) gesture.current = null;
    begin();
    setHint(false);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId) || !gesture.current) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    const p = [...pts.current.values()];
    const mx = p.reduce((a, b) => a + b.x, 0) / p.length;
    const my = p.reduce((a, b) => a + b.y, 0) / p.length;
    if (Math.hypot(mx - g.mx, my - g.my) > 6) g.moved = true;
    if (p.length > 1 && g.d > 0) {
      // 두 손가락: 처음 가운데 지점을 기준으로 확대하고, 가운데가 움직인 만큼 이동
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      const s = Math.min(MAX_SCALE * 1.2, Math.max(0.8, (g.t.s * d) / g.d));
      const z = zoomAt(g.t, s, g.mx, g.my);
      setT({ s, x: z.x + (mx - g.mx), y: z.y + (my - g.my) });
      g.moved = true;
    } else if (g.t.s > 1) {
      setT({ ...g.t, x: g.t.x + (mx - g.mx), y: g.t.y + (my - g.my) });
    }
  };
  const onUp = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.delete(e.pointerId);
    const moved = gesture.current?.moved ?? false;
    if (pts.current.size > 0) return begin(); // 손가락 하나가 남음 → 이어서 이동
    setT((cur) => clamp(cur));
    if (moved) return;
    // 탭: 두 번이면 확대/원래대로, 한 번이고 확대 전이며 그림 바깥이면 닫기
    const now = Date.now();
    const lt = lastTap.current;
    if (now - lt.at < 320 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30) {
      lastTap.current = { at: 0, x: 0, y: 0 };
      const cur = tRef.current;
      setT(cur.s > 1 ? { s: 1, x: 0, y: 0 } : clamp(zoomAt(cur, 2.5, e.clientX, e.clientY)));
      return;
    }
    lastTap.current = { at: now, x: e.clientX, y: e.clientY };
    const onImage = (e.target as HTMLElement) === img.current;
    if (!onImage && tRef.current.s === 1) {
      const x = e.clientX;
      const y = e.clientY;
      setTimeout(() => lastTap.current.x === x && lastTap.current.y === y && lastTap.current.at === now && onClose(), 330);
    }
  };
  const onWheel = (e: React.WheelEvent) => {
    const cur = tRef.current;
    const s = cur.s * Math.exp(-e.deltaY * 0.0025);
    setT(clamp(zoomAt(cur, Math.min(MAX_SCALE, Math.max(1, s)), e.clientX, e.clientY)));
    setHint(false);
  };

  const zoomed = t.s > 1;
  return (
    <div className="zm" role="dialog" aria-modal="true" aria-label={`${title} 크게 보기`}>
      <div
        ref={stage}
        className="zm-stage"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
      >
        <img
          ref={img}
          src={src}
          alt={alt}
          draggable={false}
          data-live={pts.current.size > 0 || undefined}
          style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})` }}
        />
      </div>
      <div className="zm-bar">
        <span className="zm-cap">
          <b>{title}</b>
          <small>{sub}</small>
        </span>
        {zoomed && (
          <button className="zm-reset" onClick={() => setT({ s: 1, x: 0, y: 0 })}>
            원래 크기
          </button>
        )}
      </div>
      {hint && <p className="zm-hint">두 손가락으로 벌리거나 두 번 탭해서 확대</p>}
      <button ref={closeRef} className="zm-x" onClick={onClose} aria-label="닫기">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
          <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
