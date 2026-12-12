import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Download, MessageCircle, Mic, Send, Square, Trash2, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { supabase } from "../lib/supabase";
import { LANGS, hasVoiceFor, speak, speechOutputSupported, startListening, voiceSupported } from "../lib/voice";
import { brief, greeting, PAGES, respond, type Action, type Lang, type Reply } from "./engine";

type Msg = { from: "you" | "bot"; text: string; chart?: Reply["chart"]; actions?: Action[] };
type Prefs = { lang: Lang; auto: boolean; speak: boolean };
const AUTO_PAGES = ["/orders", "/inventory", "/payments", "/suppliers"];
const CHIPS: Record<string, string[]> = { "/orders": ["Orders waiting", "Last 15 days analysis"], "/inventory": ["Low stock", "Open orders"], "/reports": ["Last 15 days analysis", "Last 30 days analysis"], "/payments": ["Unpaid bills", "Today's sales"] };
const download = (c: { name: string; content: string }) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + c.content], { type: "text/csv;charset=utf-8" })); a.download = c.name; a.click(); };

export default function ChatWidget() {
  const { shop, session } = useAuth(); const nav = useNavigate(); const { pathname } = useLocation();
  const uid = session?.user.id ?? "x"; const key = `sr_assistant_${uid}_${shop?.id ?? "x"}`;
  const load = <T,>(suffix: string, d: T): T => { try { const v = localStorage.getItem(`${key}${suffix}`); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
  const [prefs, setPrefs] = useState<Prefs>(() => load("_p", { lang: "en", auto: true, speak: false })); const [msgs, setMsgs] = useState<Msg[]>(() => load("_m", []));
  const [open, setOpen] = useState(false); const [q, setQ] = useState(""); const [busy, setBusy] = useState(false); const [rec, setRec] = useState<{ stop: () => void } | null>(null); const [err, setErr] = useState("");
  const end = useRef<HTMLDivElement>(null); const name = String((session?.user.user_metadata as { full_name?: string } | undefined)?.full_name ?? "").split(" ")[0];

  useEffect(() => { try { localStorage.setItem(`${key}_p`, JSON.stringify(prefs)); localStorage.setItem(`${key}_m`, JSON.stringify(msgs.slice(-40).map(({ from, text, chart }) => ({ from, text, chart })))); } catch { /* storage unavailable */ } }, [prefs, msgs, key]);
  useEffect(() => { if (open && shop && msgs.length === 0) setMsgs([{ from: "bot", text: greeting(prefs.lang, name, shop.name) }]); }, [open, shop?.id]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, open]);
  const seen = (p: string, set = false) => { try { const m = JSON.parse(sessionStorage.getItem("sr_assistant_seen") ?? "{}") as Record<string, number>; if (set) { m[p] = Date.now(); sessionStorage.setItem("sr_assistant_seen", JSON.stringify(m)); } return Date.now() - (m[p] ?? 0) < 10 * 60 * 1000; } catch { return false; } };

  // Auto-open with a short briefing when you visit Orders, Inventory, Payments or Suppliers.
  useEffect(() => {
    if (!prefs.auto || !shop || !AUTO_PAGES.includes(pathname) || seen(pathname)) return; let live = true;
    supabase.rpc("shop_snapshot", { p_shop: shop.id }).then(({ data }) => {
      if (!live || !data) return; const b = brief(pathname, data, prefs.lang); if (!b) return; seen(pathname, true); setOpen(true); setMsgs((m) => [...m, { from: "bot", text: b }]); if (prefs.speak) void speak(b, prefs.lang);
    });
    return () => { live = false; };
  }, [pathname, shop?.id, prefs.auto]);

  const ask = async (text: string) => {
    const t = text.trim(); if (!t || !shop || busy) return; setQ(""); setErr(""); setBusy(true);
    const hist = msgs.slice(-8).map((m) => ({ role: m.from === "you" ? ("user" as const) : ("assistant" as const), content: m.text })); setMsgs((m) => [...m, { from: "you", text: t }]);
    const r = await respond(t, { shopId: shop.id, lang: prefs.lang, history: hist, page: pathname });
    setMsgs((m) => [...m, { from: "bot", text: r.text, chart: r.chart, actions: r.actions }]); setBusy(false); if (prefs.speak) void speak(r.text, prefs.lang);
    if (r.navigate) { seen(r.navigate, true); nav(r.navigate); }
  };
  const mic = () => { setErr(""); if (rec) return rec.stop(); const r = startListening(prefs.lang); setRec(r); r.text.then(ask).catch((e: Error) => setErr(e.message)).finally(() => setRec(null)); };
  if (!shop) return null;
  const chips = CHIPS[pathname] ?? ["Today's sales", "Last 15 days analysis", "Low stock", "Open orders"];
  const max = (c: NonNullable<Reply["chart"]>) => Math.max(1, ...c.values);

  return (
    <div className="no-print">
      {!open && <button onClick={() => setOpen(true)} aria-label="Open shop assistant" className="fixed bottom-4 right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-brand text-white shadow-lg"><MessageCircle size={24} /></button>}
      {open && (
        <section role="dialog" aria-label="Shop assistant" className="fixed inset-x-2 bottom-2 z-40 flex h-[min(78vh,580px)] flex-col rounded-2xl border bg-white shadow-xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[400px]">
          <header className="flex items-center justify-between gap-2 border-b p-3"><div><div className="text-sm font-semibold">Shop assistant</div><div className="text-xs text-slate-500">{shop.name}</div></div>
            <div className="flex items-center gap-1"><select aria-label="Language" value={prefs.lang} onChange={(e) => setPrefs({ ...prefs, lang: e.target.value as Lang })} className="rounded-lg border bg-white px-2 py-1 text-xs">{LANGS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
              <button aria-label="Clear chat" title="Clear chat" onClick={() => setMsgs([])} className="rounded p-1.5 hover:bg-slate-100"><Trash2 size={16} /></button>
              <button aria-label="Close assistant" onClick={() => setOpen(false)} className="rounded p-1.5 hover:bg-slate-100"><X size={16} /></button></div></header>
          <div className="flex gap-3 border-b px-3 py-1.5 text-xs text-slate-500"><label className="flex items-center gap-1"><input type="checkbox" checked={prefs.auto} onChange={(e) => setPrefs({ ...prefs, auto: e.target.checked })} />Auto-open on Orders and Inventory</label>{speechOutputSupported() && <label className="flex items-center gap-1"><input type="checkbox" checked={prefs.speak} onChange={(e) => setPrefs({ ...prefs, speak: e.target.checked })} />Speak</label>}{prefs.speak && !hasVoiceFor(prefs.lang) && <span className="text-orange-600">No {prefs.lang === "hi" ? "Hindi" : prefs.lang === "mr" ? "Marathi" : "English"} voice on this device</span>}</div>
          <ul className="flex-1 space-y-2 overflow-y-auto p-3 text-sm" aria-live="polite">
            {msgs.map((m, i) => (
              <li key={i} className={m.from === "you" ? "text-right" : ""}><div className={`inline-block max-w-[92%] whitespace-pre-line rounded-xl px-3 py-2 text-left ${m.from === "you" ? "bg-brand text-white" : "bg-slate-100"}`}>{m.text}
                {m.chart && <div className="mt-2" aria-label="Daily sales chart"><div className="flex h-16 items-end gap-0.5">{m.chart.values.map((v, j) => <div key={j} title={`${m.chart!.labels[j]}: ₹${Math.round(v).toLocaleString("en-IN")}`} className="flex-1 rounded-t bg-cyan-400/80" style={{ height: `${Math.max(3, (v / max(m.chart!)) * 100)}%` }} />)}</div>
                  <div className="mt-0.5 flex justify-between text-[10px] text-slate-500"><span>{m.chart.labels[0]}</span><span>{m.chart.labels[m.chart.labels.length - 1]}</span></div></div>}
                {m.actions && <div className="mt-2 flex flex-wrap gap-1.5">{m.actions.map((a) => <button key={a.label} onClick={() => (a.csv ? download(a.csv) : a.to && nav(a.to))} className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs">{a.csv && <Download size={12} />}{a.label}</button>)}</div>}</div></li>))}
            {busy && <li className="text-xs text-slate-500">…</li>}<div ref={end} /></ul>
          {err && <p role="alert" className="px-3 text-xs text-red-600">{err}</p>}
          <div className="flex flex-wrap gap-1.5 px-3 pb-1">{chips.map((c) => <button key={c} onClick={() => ask(c)} className="rounded-full border px-2.5 py-1 text-xs">{c}</button>)}</div>
          <form onSubmit={(e) => { e.preventDefault(); void ask(q); }} className="flex gap-2 border-t p-3"><input aria-label="Ask the assistant" value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} placeholder="Ask or say a command…" className="flex-1 rounded-lg border bg-white px-3 py-2 text-sm" />
            {voiceSupported() && <button type="button" onClick={mic} aria-label={rec ? "Stop recording" : "Speak"} className="rounded-lg border px-3">{rec ? <Square size={16} /> : <Mic size={16} />}</button>}
            <button aria-label="Send" disabled={busy} className="rounded-lg bg-brand px-3 text-white disabled:opacity-60"><Send size={16} /></button></form>
          <p className="px-3 pb-2 text-[11px] text-slate-500">Read-only: I explain your data and open pages. I cannot approve, pay or delete.{PAGES.length ? "" : ""}</p>
        </section>)}
    </div>);
}
