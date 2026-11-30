const ROMAN: Record<string, string> = {
  I: "1", II: "2", III: "3", IV: "4", V: "5", VI: "6", VII: "7", VIII: "8", IX: "9", X: "10", XI: "11", XII: "12", XIII: "13",
};

/** 화면용 기호를 음성 엔진이 자연스럽게 읽도록 바꿈 */
export function toSpeech(text: string) {
  return text
    // 제목 속 로마 숫자는 숫자로: 〈루체른 호수 I〉 → 1, 〈컴포지션 XIII의 변주〉 → 13 (알파벳으로 읽지 않도록)
    .replace(/(^|[\s가-힣(])(XIII|XII|XI|IX|X|VIII|VII|VI|V|IV|III|II|I)(?=$|[\s.,)〉’의])/g, (_m, a: string, r: string) => a + ROMAN[r])
    // 붙여 쓴 짧은 괄호 보충은 읽지 않음: 한스(장) 아르프 → 한스 아르프, 앵티미슴(親密主義) → 앵티미슴
    .replace(/([가-힣])\(([가-힣]{1,2}|[\u4e00-\u9fff]+)\)/g, "$1")
    .replace(/\s*\([^)]*[A-Za-z][^)]*\)/g, "") // (오르세 미술관 Musée…)처럼 영문이 섞인 괄호는 생략
    .replace(/\s*\([^)]*\)(?=[가-힣])/g, "") // 작품(182.9×226.1cm)입니다 → 작품입니다
    .replace(/(\d+)\s*[~–-]\s*(\d+)\s*(년대|년|번)/g, "$1$3부터 $2$3") // 1919~22년 → 1919년부터 22년
    .replace(/(\d+)\s*·\s*(\d+)\s*번/g, "$1번과 $2번") // 43·44번 → 43번과 44번
    .replace(/(\d+)\s*[~–]\s*(\d+)/g, "$1에서 $2")
    .replace(/\s*→\s*/g, "에서 ")
    .replace(/\s*×\s*/g, " 곱하기 ")
    .replace(/(\d+(?:\.\d+)?)\s*cm/g, "$1센티미터")
    .replace(/(\d+(?:\.\d+)?)\s*m(?![A-Za-z])/g, "$1미터")
    .replace(/\s*—\s*/g, ", ")
    .replace(/(\S)·(\S)/g, "$1, $2")
    .replace(/…/g, ". ")
    .replace(/[‘’“”〈〉『』《》「」★]/g, "")
    .replace(/\s*\(([^)]*)\)/g, ", $1,")
    .replace(/,\s*([.,])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** 문장 단위로 쪼갬 — 크롬은 한 번에 15초 넘게 읽으면 중간에 끊기는 버그가 있음.
 *  정규식 뒤돌아보기(lookbehind)는 쓰지 않음: iOS 16.3 이하 Safari에서는 문법 오류로 스크립트 전체가 멈춤 */
export function splitSentences(text: string) {
  // 문장부호 뒤에 띄어쓰기가 있을 때만 나눔 (18.4 · ca. 1916 같은 숫자는 그대로). 나눈 부호는 앞 문장에 다시 붙임
  const parts = text.split(/([.!?]+["'”’)]*)\s+/);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i += 2) out.push((parts[i] + (parts[i + 1] ?? "")).trim());
  return out.filter(Boolean);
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

/** 아이폰·아이패드 (iOS의 Chrome도 Safari와 같은 음성 엔진) */
export const isIOS = () =>
  typeof navigator !== "undefined" &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/** 한국어 음성 고르기.
 *  아이폰·아이패드: 유나(Yuna) 고품질을 우선 — premium(최고품질) → enhanced(고품질) → 기본 유나 순서.
 *    iOS는 기기에 내려받아 둔 음성만 목록에 보여 주므로, 고품질이 없으면 자연히 기본 유나로 내려감.
 *    (설정 › 손쉬운 사용 › 읽기 및 말하기 › 음성 › 한국어에서 ‘유나(고품질)’을 내려받으면 더 자연스러움)
 *  그 밖의 기기: 자연스러운 고품질 음성(Google·Neural 등)을 우선 */
export function pickKoreanVoice(voices: SpeechSynthesisVoice[]) {
  const ko = voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("ko"));
  if (ko.length === 0) return undefined;
  const id = (v: SpeechSynthesisVoice) => `${v.name} ${v.voiceURI}`.toLowerCase();
  if (isIOS()) {
    const score = (v: SpeechSynthesisVoice) => {
      const s = id(v);
      let n = 0;
      if (s.includes("yuna")) n += 10;
      if (s.includes("premium")) n += 3;
      else if (/enhanced|고품질|향상/.test(s)) n += 2;
      if (s.includes("siri")) n -= 20; // 시리 음성은 웹에서 소리가 나지 않는 경우가 있음
      return n;
    };
    return [...ko].sort((a, b) => score(b) - score(a))[0];
  }
  return ko.find((v) => /yuna|sora|premium|enhanced|natural|neural|google/i.test(id(v))) ?? ko.find((v) => v.localService) ?? ko[0];
}
