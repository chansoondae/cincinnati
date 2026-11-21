/** 화면용 기호를 음성 엔진이 자연스럽게 읽도록 바꿈 */
export function toSpeech(text: string) {
  return text
    .replace(/\s*\([^)]*[A-Za-z][^)]*\)/g, "") // (오르세 미술관 Musée…)처럼 영문이 섞인 괄호는 생략
    .replace(/\s*\([^)]*\)(?=[가-힣])/g, "") // 작품(182.9×226.1cm)입니다 → 작품입니다
    .replace(/(\d+)\s*[~–-]\s*(\d+)\s*(년대|년|번)/g, "$1$3부터 $2$3") // 1919~22년 → 1919년부터 22년
    .replace(/(\d+)\s*·\s*(\d+)\s*번/g, "$1번과 $2번") // 43·44번 → 43번과 44번
    .replace(/(\d+)\s*[~–]\s*(\d+)/g, "$1에서 $2")
    .replace(/\s*→\s*/g, "에서 ")
    .replace(/\s*×\s*/g, " 곱하기 ")
    .replace(/(\d+(?:\.\d+)?)\s*cm/g, "$1센티미터")
    .replace(/\s*—\s*/g, ", ")
    .replace(/(\S)·(\S)/g, "$1, $2")
    .replace(/…/g, ". ")
    .replace(/[‘’“”〈〉『』《》「」★]/g, "")
    .replace(/\s*\(([^)]*)\)/g, ", $1,")
    .replace(/,\s*([.,])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** 문장 단위로 쪼갬 — 크롬은 한 번에 15초 넘게 읽으면 중간에 끊기는 버그가 있음 */
export function splitSentences(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export type SpeechChunk = { key: string; text: string };

/** 작품 해설을 읽을 순서대로 문장 목록으로 만듦. key는 화면에서 강조할 문단을 가리킴 */
export function docentChunks(w: { no: number; artistKo: string; titleKo: string; docent: { script: string[]; look: string[] } }) {
  const out: SpeechChunk[] = [{ key: "title", text: toSpeech(`${w.no}번. ${w.artistKo}, ${w.titleKo}.`) }];
  w.docent.script.forEach((p, i) => splitSentences(toSpeech(p)).forEach((text) => out.push({ key: `s${i}`, text })));
  out.push({ key: "lookhead", text: "이렇게 보세요." });
  w.docent.look.forEach((p, i) => splitSentences(toSpeech(p)).forEach((text) => out.push({ key: `l${i}`, text })));
  return out;
}

export const RATES = [1, 1.2, 0.85] as const;

/** 자연스러운 고품질 한국어 음성을 우선 선택 */
export function pickKoreanVoice(voices: SpeechSynthesisVoice[]) {
  const ko = voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("ko"));
  return (
    ko.find((v) => /yuna|sora|siri|premium|enhanced|natural|neural|google/i.test(v.name)) ??
    ko.find((v) => v.localService) ??
    ko[0]
  );
}
