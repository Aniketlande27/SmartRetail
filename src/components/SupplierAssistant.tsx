import { useState } from "react";
import { Mic, Send, Square } from "lucide-react";
import { LANGS, type Lang, speak, startListening, voiceSupported } from "../lib/voice";
import { inr } from "../lib/demoData";

type Flag = { code: string; message: string };
type Inv = { invoice_number: string; amount: number; status: string; flags: Flag[]; suppliers: { name: string } | null };
type Msg = { from: "you" | "bot"; text: string };
const has = (re: RegExp, q: string) => re.test(q.toLowerCase());
const T = {
  en: { hello: "Ask me about your supplier payments. I can only read and explain: I cannot approve or pay anything.", help: "Ask about: budget, approvals, duplicates, payments or bank changes.",
    budget: (s: string, b: string, l: string) => `This week you have paid ${s} of your ${b} budget. ${l} is left.`, wait: (n: number, l: string) => `${n} invoice(s) are waiting for your approval.${l}`,
    dup: (n: number) => `${n} duplicate invoice(s) were blocked.`, bank: (n: number) => `${n} invoice(s) are held because the bank details changed. Please confirm with the supplier.`, pay: (l: string) => `Recent payments: ${l}`, none: "Nothing to show yet." },
  hi: { hello: "अपने सप्लायर भुगतान के बारे में पूछिए। मैं सिर्फ़ बता सकता हूँ, मंज़ूरी या भुगतान नहीं कर सकता।", help: "पूछें: बजट, मंज़ूरी, डुप्लिकेट, भुगतान या बैंक बदलाव।",
    budget: (s: string, b: string, l: string) => `इस हफ़्ते आपने ${b} के बजट में से ${s} का भुगतान किया है। ${l} बाकी है।`, wait: (n: number, l: string) => `${n} बिल आपकी मंज़ूरी का इंतज़ार कर रहे हैं।${l}`,
    dup: (n: number) => `${n} डुप्लिकेट बिल रोके गए।`, bank: (n: number) => `${n} बिल रोके गए हैं क्योंकि बैंक विवरण बदल गए हैं। कृपया सप्लायर से पूछकर पक्का करें।`, pay: (l: string) => `हाल के भुगतान: ${l}`, none: "अभी कुछ दिखाने को नहीं है।" },
  mr: { hello: "तुमच्या पुरवठादार देयकांबद्दल विचारा. मी फक्त सांगू शकतो, मंजुरी किंवा देयक करू शकत नाही.", help: "विचारा: बजेट, मंजुरी, दुहेरी बिले, देयके किंवा बँक बदल.",
    budget: (s: string, b: string, l: string) => `या आठवड्यात तुम्ही ${b} च्या बजेटपैकी ${s} दिले आहेत. ${l} शिल्लक आहे.`, wait: (n: number, l: string) => `${n} बिले तुमच्या मंजुरीची वाट पाहत आहेत.${l}`,
    dup: (n: number) => `${n} दुहेरी बिले थांबवली गेली.`, bank: (n: number) => `${n} बिले थांबवली आहेत कारण बँक तपशील बदलले आहेत. कृपया पुरवठादाराकडून खात्री करा.`, pay: (l: string) => `अलीकडील देयके: ${l}`, none: "अजून दाखवण्यासारखे काही नाही." },
} as const;

export default function SupplierAssistant({ invs, budget, spent }: { invs: Inv[]; budget: number; spent: number }) {
  const [lang, setLang] = useState<Lang>("en"); const [msgs, setMsgs] = useState<Msg[]>([{ from: "bot", text: T.en.hello }]); const [q, setQ] = useState(""); const [talk, setTalk] = useState(true);
  const [rec, setRec] = useState<{ stop: () => void } | null>(null); const [err, setErr] = useState(""); const t = T[lang];
  const answer = (text: string): string => {
    const k = text.toLowerCase(); const hold = invs.filter((i) => i.status === "needs_approval");
    if (has(/budget|बजट|बजेट|spent|खर्च|कितना|किती/, k)) return t.budget(inr(spent), inr(budget), inr(Math.max(0, budget - spent)));
    if (has(/duplicate|डुप्लिकेट|दुहेरी|दोहरा/, k)) return t.dup(invs.filter((i) => i.flags.some((f) => f.code === "duplicate_invoice")).length);
    if (has(/bank|बैंक|बँक|खाता|खाते/, k)) return t.bank(invs.filter((i) => i.status === "needs_approval" && i.flags.some((f) => f.code === "bank_details_changed")).length);
    if (has(/approv|pending|wait|मंज़ूर|मंजूर|मंजुरी|प्रतीक्षा|इंतज़ार/, k)) return t.wait(hold.length, hold.slice(0, 3).map((i) => ` ${i.invoice_number} (${i.suppliers?.name ?? ""}) ${inr(i.amount)}`).join(";"));
    if (has(/paid|payment|भुगतान|पेमेंट|पैसे|देयक|दिले/, k)) { const p = invs.filter((i) => i.status === "paid").slice(0, 3); return p.length ? t.pay(p.map((i) => `${i.invoice_number} ${inr(i.amount)}`).join(", ")) : t.none; }
    return t.help;
  };
  const ask = (text: string) => { if (!text.trim()) return; const a = answer(text); setMsgs((m) => [...m, { from: "you", text }, { from: "bot", text: a }]); setQ(""); if (talk) void speak(a, lang); };
  const mic = () => {
    setErr(""); if (rec) { rec.stop(); return; }
    const r = startListening(lang); setRec(r);
    r.text.then(ask).catch((e: Error) => setErr(e.message)).finally(() => setRec(null));
  };
  return (
    <div className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Voice and chat assistant</h2>
        <div className="flex items-center gap-2 text-sm"><select aria-label="Language" value={lang} onChange={(e) => { const l = e.target.value as Lang; setLang(l); setMsgs([{ from: "bot", text: T[l].hello }]); }} className="rounded-lg border bg-white px-2 py-1.5">{LANGS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          <label className="flex items-center gap-1"><input type="checkbox" checked={talk} onChange={(e) => setTalk(e.target.checked)} />Speak answers</label></div></div>
      <ul className="max-h-72 space-y-2 overflow-y-auto text-sm" aria-live="polite">{msgs.map((m, i) => <li key={i} className={m.from === "you" ? "text-right" : ""}><span className={`inline-block max-w-[85%] rounded-xl px-3 py-2 ${m.from === "you" ? "bg-brand text-white" : "bg-slate-100"}`}>{m.text}</span></li>)}</ul>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="flex gap-2"><input aria-label="Your question" value={q} onChange={(e) => setQ(e.target.value)} placeholder={lang === "en" ? "Type a question" : lang === "hi" ? "सवाल लिखें" : "प्रश्न लिहा"} className="flex-1 rounded-lg border bg-white px-3 py-2 text-sm" />
        {voiceSupported() && <button type="button" onClick={mic} aria-label={rec ? "Stop recording" : "Speak"} className="rounded-lg border px-3">{rec ? <Square size={16} /> : <Mic size={16} />}</button>}
        <button aria-label="Send" className="rounded-lg bg-brand px-3 text-white"><Send size={16} /></button></form>
      <p className="text-xs text-slate-500">Read-only: the assistant explains your data but cannot approve or pay. Voice uses your browser's speech tools (Chrome or Edge work best for Hindi and Marathi).</p>
    </div>);
}
