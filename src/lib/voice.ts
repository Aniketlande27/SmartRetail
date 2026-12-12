import { supabase } from "./supabase";
// Voice input/output. With VITE_BHASHINI_ENABLED=true it uses the `bhashini` server function; otherwise the browser's own speech tools (Chrome supports hi-IN and mr-IN).
export type Lang = "en" | "hi" | "mr";
export const LANGS: [Lang, string][] = [["en", "English"], ["hi", "हिन्दी"], ["mr", "मराठी"]];
const BCP: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
const BHASHINI = import.meta.env.VITE_BHASHINI_ENABLED === "true";
type SR = { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { 0: { transcript: string } } } }) => void; onerror: () => void; onend: () => void; start: () => void; stop: () => void };
const SRCtor = () => (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;
export const voiceSupported = () => (BHASHINI ? !!navigator.mediaDevices?.getUserMedia : !!SRCtor());

async function toWavBase64(blob: Blob): Promise<string> { // Bhashini expects 16 kHz mono WAV
  const ctx = new AudioContext(); const dec = await ctx.decodeAudioData(await blob.arrayBuffer()); void ctx.close();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(dec.duration * 16000)), 16000); const src = off.createBufferSource(); src.buffer = dec; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0); const v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) { const s = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  const b = new Uint8Array(v.buffer); let bin = ""; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(bin);
}

export function startListening(lang: Lang): { stop: () => void; text: Promise<string> } {
  if (BHASHINI) {
    let stopFn = () => {};
    const text = (async () => {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const rec = new MediaRecorder(stream); const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data); const done = new Promise<void>((res) => { rec.onstop = () => res(); }); stopFn = () => rec.stop(); rec.start(); await done; stream.getTracks().forEach((t) => t.stop());
      const { data, error } = await supabase.functions.invoke("bhashini", { body: { action: "asr", lang, audio: await toWavBase64(new Blob(chunks)) } });
      if (error || !data?.text) throw new Error("Could not understand the audio."); return String(data.text);
    })();
    return { stop: () => stopFn(), text };
  }
  const C = SRCtor(); if (!C) return { stop: () => {}, text: Promise.reject(new Error("Voice input is not supported in this browser.")) };
  const r = new C(); r.lang = BCP[lang]; r.interimResults = false;
  const text = new Promise<string>((res, rej) => { r.onresult = (e) => res(e.results[0][0].transcript); r.onerror = () => rej(new Error("Could not hear you.")); r.onend = () => rej(new Error("No speech heard.")); }); r.start();
  return { stop: () => r.stop(), text };
}

export async function speak(text: string, lang: Lang): Promise<void> {
  try {
    if (BHASHINI) { const { data } = await supabase.functions.invoke("bhashini", { body: { action: "tts", lang, text } }); if (data?.audio) { await new Audio(`data:audio/wav;base64,${data.audio}`).play(); return; } }
    if ("speechSynthesis" in window) { const u = new SpeechSynthesisUtterance(text); u.lang = BCP[lang]; window.speechSynthesis.speak(u); }
  } catch { /* speaking is optional */ }
}
