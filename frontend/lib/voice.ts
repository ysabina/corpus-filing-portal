// Speech helpers. Picks the most natural voice the browser has (neural and premium voices first),
// speaks at a relaxed pace, and gives each manager a slightly different pitch.
let cached: SpeechSynthesisVoice[] | null = null;
const PREFER = [/natural/i, /neural/i, /premium/i, /enhanced/i, /google uk english/i, /google us english/i, /samantha/i, /daniel/i, /karen/i, /serena/i, /moira/i];

export function voices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const v = window.speechSynthesis.getVoices();
  if (v.length) cached = v;
  return cached ?? [];
}

export function bestVoice(seed = 0): SpeechSynthesisVoice | null {
  const en = voices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  for (const re of PREFER) { const m = en.filter((v) => re.test(v.name)); if (m.length) return m[seed % m.length]; }
  return en[0] ?? null;
}

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export function speak(text: string, who = "", onEnd?: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) { onEnd?.(); return; }
  window.speechSynthesis.cancel();
  const h = hash(who);
  // short sentences with small pauses sound less flat than one long utterance
  const parts = text.replace(/\s+/g, " ").split(/(?<=[.?!])\s+/).filter(Boolean);
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    const v = bestVoice(h); if (v) u.voice = v;
    u.rate = 0.96 + (h % 5) * 0.01; u.pitch = 0.92 + (h % 7) * 0.025;
    if (i === parts.length - 1 && onEnd) u.onend = () => onEnd();
    window.speechSynthesis.speak(u);
  });
}
export const hush = () => { if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); };

// Browser speech recognition (Chrome, Edge, Safari). Elsewhere the learner types.
export type Rec = { continuous: boolean; interimResults: boolean; lang: string; start: () => void; stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
export const getRec = (): (new () => Rec) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
