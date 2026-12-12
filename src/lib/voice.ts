// Voice input and spoken answers using the browser's built-in speech toolkit (Web Speech API). Nothing is sent to our servers.
// Speech recognition works best in Chrome or Edge (Hindi and Marathi included). Spoken answers need a voice for the language installed on the device.
export type Lang = "en" | "hi" | "mr";
export const LANGS: [Lang, string][] = [["en", "English"], ["hi", "हिन्दी"], ["mr", "मराठी"]];
const BCP: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
type SR = { lang: string; interimResults: boolean; maxAlternatives: number; onresult: (e: { results: { 0: { 0: { transcript: string } } } }) => void; onerror: (e: { error?: string }) => void; onend: () => void; start: () => void; stop: () => void };
const SRCtor = () => (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;
export const voiceSupported = () => !!SRCtor();
export const speechOutputSupported = () => "speechSynthesis" in window;

const reason = (code: string | undefined) => code === "not-allowed" || code === "service-not-allowed" ? "Microphone access is blocked. Allow it in the browser's address bar and try again."
  : code === "no-speech" ? "I didn't hear anything. Try again." : code === "language-not-supported" ? "This browser can't recognise that language. Try Chrome or Edge." : code === "audio-capture" ? "No microphone was found." : "Could not hear you. Please try again.";

export function startListening(lang: Lang): { stop: () => void; text: Promise<string> } {
  const C = SRCtor(); if (!C) return { stop: () => {}, text: Promise.reject(new Error("Voice input is not supported in this browser. Try Chrome or Edge.")) };
  const r = new C(); r.lang = BCP[lang]; r.interimResults = false; r.maxAlternatives = 1;
  const text = new Promise<string>((res, rej) => { r.onresult = (e) => res(e.results[0][0].transcript); r.onerror = (e) => rej(new Error(reason(e.error))); r.onend = () => rej(new Error(reason("no-speech"))); });
  try { r.start(); } catch { return { stop: () => {}, text: Promise.reject(new Error(reason(undefined))) }; }
  return { stop: () => r.stop(), text };
}

export function hasVoiceFor(lang: Lang): boolean { return speechOutputSupported() && window.speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith(lang)); }
export async function speak(text: string, lang: Lang): Promise<void> {
  if (!speechOutputSupported()) return;
  try {
    window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = BCP[lang];
    const v = window.speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().replace("_", "-") === BCP[lang].toLowerCase()) ?? window.speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(lang));
    if (v) u.voice = v; window.speechSynthesis.speak(u);
  } catch { /* speaking is optional */ }
}
