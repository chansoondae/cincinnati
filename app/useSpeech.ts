"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pickKoreanVoice, type SpeechChunk } from "./speech";

/** 브라우저 음성 합성으로 문장 목록을 차례로 읽음.
 *  active = 지금 읽는 문단 key (null = 정지), pos = 지금 문장 위치 / 전체 문장 수 */
export function useSpeech(onDone?: () => void) {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [pos, setPos] = useState<{ i: number; n: number } | null>(null);
  const runId = useRef(0); // 정지·재시작 시 이전 재생의 콜백을 무시하기 위한 토큰
  const current = useRef<SpeechSynthesisUtterance | null>(null); // GC로 onend가 사라지는 크롬 버그 방지
  const voice = useRef<SpeechSynthesisVoice | undefined>(undefined);
  const index = useRef(0); // 지금 읽는 문장 위치 (속도 변경 시 이어 읽기용)
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    setSupported(true);
    const synth = window.speechSynthesis;
    const loadVoice = () => (voice.current = pickKoreanVoice(synth.getVoices()));
    loadVoice(); // 크롬은 음성 목록을 비동기로 불러오므로 voiceschanged 때 다시 고름
    synth.addEventListener?.("voiceschanged", loadVoice);
    return () => {
      runId.current++;
      synth.removeEventListener?.("voiceschanged", loadVoice);
      try {
        synth.cancel();
      } catch {}
    };
  }, []);

  const stop = useCallback(() => {
    runId.current++;
    current.current = null;
    try {
      window.speechSynthesis.cancel();
    } catch {}
    setActive(null);
    setPos(null);
  }, []);

  const play = useCallback(
    (chunks: SpeechChunk[], from: number, rate: number) => {
      if (!("speechSynthesis" in window) || chunks.length === 0) return;
      const synth = window.speechSynthesis;
      const id = ++runId.current;
      // 주의: 여기서 synth.resume()을 부르지 않음 — iOS Safari·Chrome에서 그 뒤의 speak()가 소리 없이 무시되는 원인
      // 또 첫 speak()는 버튼을 누른 그 순간(같은 호출 안)에 불러야 iOS가 소리를 허용함 → 지연 없이 바로 읽기 시작
      synth.cancel();
      if (!voice.current) voice.current = pickKoreanVoice(synth.getVoices());

      const speakAt = (i: number) => {
        if (id !== runId.current) return;
        if (i >= chunks.length) {
          current.current = null;
          index.current = 0;
          setActive(null);
          setPos(null);
          doneRef.current?.();
          return;
        }
        index.current = i;
        setPos({ i, n: chunks.length });
        const u = new SpeechSynthesisUtterance(chunks[i].text);
        u.lang = "ko-KR";
        u.rate = rate;
        if (voice.current) u.voice = voice.current;
        u.onstart = () => id === runId.current && setActive(chunks[i].key);
        u.onend = () => speakAt(i + 1);
        u.onerror = (e) => {
          if (id !== runId.current) return;
          if (e.error === "interrupted" || e.error === "canceled") return; // 다른 재생이 끼어듦
          // 브라우저가 소리 내기를 막음(버튼을 누르지 않은 자동 재생 등) → 멈춤. 나머지 오류는 그 문장만 건너뜀
          if (e.error === "not-allowed") stop();
          else speakAt(i + 1);
        };
        current.current = u;
        synth.speak(u);
      };

      setActive(chunks[from].key); // onstart가 늦게 오는 기기에서도 바로 반응하도록
      speakAt(from);
    },
    [stop],
  );

  return { supported, speaking: active !== null, active, pos, index, play, stop };
}
