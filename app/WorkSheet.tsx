"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { chapters, sections, type Work } from "./data";
import { docentChunks, isIOS } from "./speech";
import { GearIcon } from "./Settings";
import { useFocusTrap } from "./useFocusTrap";
import { useSpeech } from "./useSpeech";

const pad = (n: number) => String(n).padStart(2, "0");

type Props = {
  work: Work;
  rate: number;
  autoNext: boolean;
  prevNo?: number;
  nextNo?: number;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onSettings: () => void;
  /** 작품 이미지를 크게 보기 */
  onZoom: () => void;
  /** 설정 창이 위에 열려 있으면 키보드·스와이프를 받지 않음 */
  covered: boolean;
};

export default function WorkSheet({ work: w, rate, autoNext, prevNo, nextNo, onClose, onPrev, onNext, onSettings, onZoom, covered }: Props) {
  const sec = sections.find((s) => s.id === w.section)!;
  const ch = chapters.find((c) => c.no === sec.chapter)!;
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef);
  const touchX = useRef<{ x: number; y: number } | null>(null);
  const chunks = useMemo(() => docentChunks(w), [w]);
  const pendingPlay = useRef(false);

  const speech = useSpeech(() => {
    // 해설이 끝남: 이어 듣기가 켜져 있으면 다음 작품으로 넘어가 이어서 읽음
    if (autoNext && onNext) {
      pendingPlay.current = true;
      onNext();
    }
  });

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onPrev?.();
      if (e.key === "ArrowRight") onNext?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, onPrev, onNext]);

  /* 작품이 바뀌면: 맨 위로, 음성 정지 (이어 듣기로 넘어온 경우는 새 작품을 바로 읽음) */
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
    panelRef.current?.focus({ preventScroll: true });
    if (pendingPlay.current) {
      pendingPlay.current = false;
      const id = setTimeout(() => speech.play(chunks, 0, rate), 400);
      return () => clearTimeout(id);
    }
    speech.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.no]);

  /* 듣는 중에 속도를 바꾸면 읽던 문장부터 새 속도로 */
  const firstRate = useRef(true);
  useEffect(() => {
    if (firstRate.current) return void (firstRate.current = false);
    if (speech.speaking) speech.play(chunks, speech.index.current, rate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rate]);

  /* 머리의 번호·제목: 본문의 큰 제목이 머리 뒤로 사라지면 나타남 (처음에는 분류만 보여 제목이 두 번 보이지 않게) */
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [titleOut, setTitleOut] = useState(false);
  useEffect(() => {
    const root = panelRef.current;
    const el = titleRef.current;
    if (!root || !el) return;
    const head = root.querySelector<HTMLElement>(".sheet-top")?.offsetHeight ?? 70;
    const io = new IntersectionObserver(([e]) => setTitleOut(!e.isIntersecting && e.boundingClientRect.top < e.rootBounds!.top + head), {
      root,
      rootMargin: `-${head}px 0px 0px 0px`,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [w.no]);

  /* 읽고 있는 문단을 창 가운데로 */
  useEffect(() => {
    if (!speech.active || speech.active === "title") return;
    panelRef.current?.querySelector<HTMLElement>(`[data-k="${speech.active}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [speech.active]);

  /* 공유: 휴대폰 기본 공유 창, 없으면 링크 복사 */
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flash = (msg: string, ms = 1800) => {
    clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const share = async () => {
    const url = `${location.origin}${location.pathname}#${w.no}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${w.titleKo} — ${w.artistKo}`, text: `신시내티 미술관전 ${pad(w.no)} 〈${w.titleKo}〉`, url });
      } catch {}
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      flash("링크를 복사했어요");
    } catch {
      window.prompt("이 작품 링크", url);
    }
  };

  const toggle = () => {
    if (speech.speaking) return speech.stop();
    speech.play(chunks, 0, rate); // iOS: 버튼을 누른 이 호출 안에서 바로 읽기 시작해야 소리가 남
    // 아이폰은 무음 모드(벨소리 스위치)면 음성도 나오지 않음 → 처음 들을 때 한 번 안내
    try {
      if (isIOS() && !sessionStorage.getItem("cin-ios-sound")) {
        sessionStorage.setItem("cin-ios-sound", "1");
        flash("소리가 안 들리면 무음 모드를 끄고 음량을 올려 주세요", 5000);
      }
    } catch {}
  };
  const progress = speech.pos ? ((speech.pos.i + 1) / speech.pos.n) * 100 : 0;

  return (
    <div className="sheet-wrap" role="dialog" aria-modal="true" aria-label={`${w.no}번 ${w.titleKo}`}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div
        className="sheet"
        ref={panelRef}
        tabIndex={-1}
        onTouchStart={(e) => (touchX.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => {
          if (!touchX.current || covered) return;
          const dx = e.changedTouches[0].clientX - touchX.current.x;
          const dy = e.changedTouches[0].clientY - touchX.current.y;
          touchX.current = null;
          if (Math.abs(dy) > Math.abs(dx) * 0.7) return; // 세로 스크롤은 넘기기로 치지 않음
          if (dx > 70) onPrev?.();
          if (dx < -70) onNext?.();
        }}
      >
        {/* 머리: 스크롤해도 위에 고정 — 번호·제목 · 설정 · 닫기 */}
        <header className="sheet-top">
          <div className="sheet-grip" aria-hidden />
          <div className="sheet-head">
            <div className="sheet-head-text" data-out={titleOut || undefined}>
              <span className="sh-a" aria-hidden={titleOut || undefined}>
                {ch.no} {ch.ko} › {sec.ko} · <b>{sec.floor}</b>
              </span>
              <span className="sh-b" aria-hidden={!titleOut || undefined}>
                <span className="sheet-crumb">
                  {ch.no} {ch.ko} › {sec.ko} · <b>{sec.floor}</b>
                </span>
                <span className="sheet-head-title">
                  <em>{pad(w.no)}</em>
                  {w.titleKo}
                </span>
              </span>
            </div>
            <button className="sheet-icon" onClick={share} aria-label="이 작품 공유">
              <ShareIcon />
            </button>
            <button className="sheet-icon" onClick={onSettings} aria-label="설정" aria-haspopup="dialog">
              <GearIcon size={19} />
            </button>
            <button className="sheet-icon sheet-close" onClick={onClose} aria-label="닫기">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          {toast && (
            <p className="sheet-toast" role="status">
              {toast}
            </p>
          )}
        </header>

        <div className="sheet-main">
          <ArtImage w={w} onZoom={onZoom} />

          <div className="sheet-body">
            <div className="sheet-no">
              {pad(w.no)}
              {w.highlight && <span className="sheet-hl">★ 주요작</span>}
            </div>
            <h2 className="sheet-title" ref={titleRef}>
                {w.titleKo}
              </h2>
            <p className="sheet-title-en">{w.title}</p>
            <p className="sheet-title-ja" lang="ja">
              {w.titleJa}
            </p>

            <p className="sheet-artist">
              {w.artistKo}
              <span>{w.artist}</span>
            </p>

            <section className={`docent ${w.highlight ? "hl" : ""} ${speech.speaking ? "reading" : ""}`} aria-label="도슨트 해설">
              <div className="docent-head">
                <h3>도슨트</h3>
                {speech.speaking && speech.pos ? (
                  <span className="docent-now" aria-live="polite">
                    <i aria-hidden />
                    듣는 중 · {rate.toFixed(1)}×
                  </span>
                ) : speech.supported ? (
                  <span className="docent-hint">아래 ▶ 버튼으로 들어 보세요</span>
                ) : null}
              </div>
              {w.docent.script.map((p, i) => (
                <p key={i} data-k={`s${i}`} className={speech.active === `s${i}` ? "speaking" : undefined}>
                  {p}
                </p>
              ))}
              <div className="look">
                <h4 data-k="lookhead" className={speech.active === "lookhead" ? "speaking" : undefined}>
                  이렇게 보세요
                </h4>
                <ul>
                  {w.docent.look.map((l, i) => (
                    <li key={i} data-k={`l${i}`} className={speech.active === `l${i}` ? "speaking" : undefined}>
                      {l}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <dl className="sheet-facts">
              <div>
                <dt>제작연도</dt>
                <dd>{w.year}</dd>
              </div>
              <div>
                <dt>기법·재료</dt>
                <dd>
                  {w.mediumKo}
                  <small>{w.medium}</small>
                </dd>
              </div>
              <div>
                <dt>크기</dt>
                <dd>
                  {w.size} cm<small>{w.size.split("×").length === 3 ? "높이 × 너비 × 깊이" : "세로 × 가로"}</small>
                </dd>
              </div>
            </dl>

            <SizeCompare size={w.size} sculpture={w.size.split("×").length === 3} />

            {/* 오디오 도슨트 플레이어: 이전 · 듣기 · 다음 (창 아래에 고정) */}
            <nav className="dock" aria-label="오디오 도슨트">
              <div className="dock-bar">
                {speech.speaking && <i className="dock-prog" style={{ width: `${progress}%` }} aria-hidden />}
                <button className="dock-side" onClick={onPrev} disabled={!onPrev} aria-label={prevNo ? `이전 작품 ${pad(prevNo)}` : "이전 작품"}>
                  <span className="ds-btn">
                    <SkipIcon dir="prev" />
                  </span>
                  <span className="ds-lbl">
                    이전 {prevNo && <em>{pad(prevNo)}</em>}
                  </span>
                </button>
                <button
                  className={`dock-play ${speech.speaking ? "on" : ""}`}
                  onClick={toggle}
                  disabled={!speech.supported}
                  aria-pressed={speech.speaking}
                  aria-label={speech.speaking ? "도슨트 멈추기" : "도슨트 듣기"}
                >
                  <span className="disc">{speech.speaking ? <PauseIcon /> : <PlayIcon />}</span>
                  <span className="lbl">{!speech.supported ? "음성 미지원" : speech.speaking ? "멈추기" : "도슨트 듣기"}</span>
                </button>
                <button className="dock-side" onClick={onNext} disabled={!onNext} aria-label={nextNo ? `다음 작품 ${pad(nextNo)}` : "다음 작품"}>
                  <span className="ds-btn">
                    <SkipIcon dir="next" />
                  </span>
                  <span className="ds-lbl">
                    다음 {nextNo && <em>{pad(nextNo)}</em>}
                  </span>
                </button>
              </div>
            </nav>
          </div>
        </div>
      </div>
    </div>
  );
}

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12" />
  </svg>
);

/* 이전·다음 작품: 음악 플레이어의 ‘이전 곡/다음 곡’ 모양 (세모 + 막대). 이전은 좌우 반전 */
const SkipIcon = ({ dir }: { dir: "prev" | "next" }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
    <g transform={dir === "prev" ? "matrix(-1 0 0 1 24 0)" : undefined}>
      <path d="M5.8 6.6v10.8c0 .86.98 1.36 1.67.85l7.3-5.4c.57-.42.57-1.28 0-1.7l-7.3-5.4c-.69-.51-1.67-.01-1.67.85Z" fill="currentColor" />
      <rect x="16" y="5.6" width="2.4" height="12.8" rx="1.2" fill="currentColor" />
    </g>
  </svg>
);
/* 재생 세모: 무게중심(12,12)이 원의 중심에 오도록 그림 */
const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden>
    <path d="M8.2 5.4 19.6 12 8.2 18.6Z" fill="currentColor" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
  </svg>
);
const PauseIcon = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden>
    <rect x="6.75" y="5" width="4" height="14" rx="1.6" fill="currentColor" />
    <rect x="13.25" y="5" width="4" height="14" rx="1.6" fill="currentColor" />
  </svg>
);

/** 키 170cm 사람과 작품 크기를 같은 축척으로 비교 */
function SizeCompare({ size, sculpture }: { size: string; sculpture: boolean }) {
  const [h, wd] = size.split("×").map(Number);
  const PERSON = 170;
  const plinth = sculpture ? 95 : 0;
  // 회화: 중심 높이 150cm에 건다고 가정, 조각: 95cm 좌대 위
  const bottom = sculpture ? plinth : Math.max(20, 150 - h / 2);
  const top = bottom + h;
  const sceneH = Math.max(PERSON, top) + 15;
  const gap = 30;
  const personW = 46;
  const sceneW = 20 + personW + gap + Math.max(wd, sculpture ? 40 : 0) + 20;
  const artX = 20 + personW + gap;
  const y = (v: number) => sceneH - v; // 바닥 = 0
  const plinthW = Math.max(wd + 12, 40);

  return (
    <figure className="size-compare">
      <svg viewBox={`0 0 ${sceneW} ${sceneH}`} role="img" aria-label={`키 170cm 사람과 비교한 작품 크기 ${size}cm`}>
        <line x1="0" x2={sceneW} y1={y(0)} y2={y(0)} className="sc-floor" />
        {/* person */}
        <g className="sc-person" transform={`translate(${20}, ${y(PERSON)})`}>
          <circle cx={personW / 2} cy="12" r="11" />
          <path
            d="M6 30 h34 a6 6 0 0 1 6 6 v52 h-8 v-44 h-3 v126 h-11 v-74 h-2 v74 h-11 v-126 h-3 v44 h-8 v-52 a6 6 0 0 1 6 -6z"
          />
        </g>
        {sculpture && (
          <rect x={artX + wd / 2 - plinthW / 2} y={y(plinth)} width={plinthW} height={plinth} className="sc-plinth" />
        )}
        <rect x={artX} y={y(top)} width={wd} height={h} className={sculpture ? "sc-sculpt" : "sc-art"} />
        <text x={artX + wd / 2} y={y(top) - 5} textAnchor="middle" className="sc-label">
          {wd}cm
        </text>
      </svg>
      <figcaption>키 170cm 사람과의 크기 비교 {sculpture ? "(좌대 위 조각)" : "(화면 중심 150cm 높이 기준)"}</figcaption>
    </figure>
  );
}

function ArtImage({ w, onZoom }: { w: Work; onZoom: () => void }) {
  const search = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${w.artist} ${w.title} Cincinnati Art Museum`)}`;
  if (w.image) {
    return (
      <figure className="art">
        <div className="art-frame">
          <button type="button" className="art-btn" onClick={onZoom} aria-label={`${w.artistKo} 〈${w.titleKo}〉 크게 보기`} aria-haspopup="dialog">
            <img src={w.image} alt="" />
            <span className="art-zoom" aria-hidden>
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3.5h4.5V8M16.5 3.5 11.5 8.5M8 16.5H3.5V12M3.5 16.5l5-5" />
              </svg>
            </span>
          </button>
        </div>
      </figure>
    );
  }
  return (
    <figure className="art art-empty">
      <div className="art-frame">
        <span>{w.artistKo}</span>
        <b>〈{w.titleKo}〉</b>
        <small>{COPYRIGHTED.has(w.artist) ? "저작권 보호 기간 중인 작품이라 이미지를 싣지 않았습니다." : "공개된 이미지를 찾지 못했습니다."}</small>
        <a href={search} target="_blank" rel="noreferrer">이미지 검색 ↗</a>
      </div>
    </figure>
  );
}

const COPYRIGHTED = new Set([
  "Pablo Picasso", "Marc Chagall", "Georges Braque", "Pierre Soulages", "Alberto Giacometti", "Georges Rouault",
  "Hans (Jean) Arp", "Marie Laurencin", "Marino Marini", "Oskar Kokoschka", "Jean Metzinger", "Lotte Laserstein",
]);
