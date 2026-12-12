import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { inr } from "../lib/demoData";
import { useTick } from "../lib/useTick";
import { inputCls } from "./auth/AuthShell";
import { parseInvoiceText, type Parsed } from "../lib/invoiceParse";
import SupplierAssistant from "../components/SupplierAssistant";

type Sup = { id: string; name: string; phone: string | null; account_no: string | null; ifsc: string | null; upi_id: string | null; is_demo: boolean };
type PO = { id: string; supplier_id: string; po_number: string; amount: number; description: string | null };
type Flag = { code: string; message: string };
type Inv = { id: string; supplier_id: string; invoice_number: string; amount: number; invoice_date: string | null; status: string; flags: Flag[]; expected_status: string | null; approved_by: string | null; created_at: string; suppliers: { name: string } | null };
type Log = { id: string; event: string; message: string; amount: number | null; created_at: string };
type Rules = { weekly_budget: number; cash_balance: number | null; cash_buffer: number; amount_tolerance_pct: number };
const BADGE: Record<string, string> = { paid: "bg-green-100 text-green-700", needs_approval: "bg-orange-100 text-orange-700", blocked: "bg-red-100 text-red-700", budget_stop: "bg-purple-100 text-purple-700", rejected: "bg-slate-100 text-slate-600" };
const LABEL: Record<string, string> = { paid: "Paid (test)", needs_approval: "Needs your approval", blocked: "Blocked", budget_stop: "Stopped by budget", rejected: "Rejected" };
const box = "rounded-xl border bg-white p-4 shadow-sm"; const sm = "w-full rounded-lg border bg-white px-3 py-2 text-sm";
const weekStart = () => { const d = new Date(); const k = (d.getUTCDay() + 6) % 7; return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - k)).toISOString(); };

export default function Suppliers() {
  const { shop } = useAuth(); const tick = useTick(15000); const isOwner = shop?.role === "owner"; const canEdit = isOwner || shop?.role === "manager";
  const [tab, setTab] = useState<"invoices" | "suppliers" | "log" | "rules" | "assistant">("invoices");
  const [sups, setSups] = useState<Sup[]>([]); const [pos, setPos] = useState<PO[]>([]); const [invs, setInvs] = useState<Inv[]>([]); const [log, setLog] = useState<Log[]>([]);
  const [rules, setRules] = useState<Rules | null>(null); const [spent, setSpent] = useState(0); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(async () => {
    if (!shop) return;
    const [a, b, c, d, e, f] = await Promise.all([
      supabase.from("suppliers").select("*").eq("shop_id", shop.id).order("name"), supabase.from("purchase_orders").select("id,supplier_id,po_number,amount,description").eq("shop_id", shop.id).order("created_at", { ascending: false }),
      supabase.from("supplier_invoices").select("*, suppliers(name)").eq("shop_id", shop.id).order("seq", { ascending: false }).limit(200),
      supabase.from("payment_log").select("id,event,message,amount,created_at").eq("shop_id", shop.id).order("created_at", { ascending: false }).limit(300),
      supabase.from("shop_settings").select("weekly_budget,cash_balance,cash_buffer,amount_tolerance_pct").eq("shop_id", shop.id).maybeSingle(),
      supabase.from("supplier_payments").select("amount").eq("shop_id", shop.id).gte("created_at", weekStart())]);
    setSups((a.data ?? []) as Sup[]); setPos((b.data ?? []) as PO[]); setInvs((c.data ?? []) as unknown as Inv[]); setLog((d.data ?? []) as Log[]);
    if (e.data) setRules(e.data as Rules); setSpent((f.data ?? []).reduce((s, x) => s + Number(x.amount), 0));
  }, [shop?.id]);
  useEffect(() => { load(); }, [load, tick]);
  const run = async (fn: PromiseLike<{ error: { message: string } | null }>, ok = "") => { setErr(""); setMsg(""); const { error } = await fn; if (error) setErr(error.message); else if (ok) setMsg(ok); load(); return !error; };

  const report = useMemo(() => {
    const has = (i: Inv, c: string) => i.flags.some((f) => f.code === c); const demo = invs.filter((i) => i.expected_status);
    return { total: invs.length, paid: invs.filter((i) => i.status === "paid").length, dup: invs.filter((i) => has(i, "duplicate_invoice")).length, bank: invs.filter((i) => has(i, "bank_details_changed")).length,
      amt: invs.filter((i) => has(i, "amount_mismatch")).length, budget: invs.filter((i) => has(i, "over_budget")).length, waiting: invs.filter((i) => i.status === "needs_approval").length,
      violations: invs.filter((i) => i.status === "paid" && i.flags.length > 0 && !i.approved_by).length, demoN: demo.length, demoOk: demo.filter((i) => i.status === i.expected_status).length };
  }, [invs]);
  const exportCsv = () => {
    const rows = [["Date", "Event", "Amount", "Message"], ...log.map((l) => [new Date(l.created_at).toLocaleString("en-IN"), l.event, l.amount ?? "", l.message])];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" })); a.download = "supplier-payment-log.csv"; a.click();
  };
  const tabBtn = (k: typeof tab, l: string) => <button key={k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 text-sm ${tab === k ? "bg-brand text-white" : ""}`}>{l}</button>;

  return (
    <div className="space-y-4">
      <div><h1 className="text-xl font-bold">Suppliers</h1><p className="text-sm text-slate-500">Test mode only: no real money moves. Use synthetic bank details, never real banking credentials.</p></div>
      {rules && <div className={box}><div className="flex justify-between text-sm"><span>This week's supplier payments</span><b>{inr(spent)} of {inr(rules.weekly_budget)}</b></div>
        <div className="mt-2 h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${spent > rules.weekly_budget * 0.9 ? "bg-orange-500" : "bg-brand"}`} style={{ width: `${Math.min(100, rules.weekly_budget ? (spent / rules.weekly_budget) * 100 : 0)}%` }} /></div></div>}
      <div className="inline-flex flex-wrap rounded-lg border bg-white p-1">{tabBtn("invoices", "Invoices")}{tabBtn("suppliers", "Suppliers and orders")}{tabBtn("log", "Payment log")}{tabBtn("rules", "Rules and report")}{tabBtn("assistant", "Voice assistant")}</div>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}{msg && <p role="status" className="text-sm text-green-700">{msg}</p>}
      {tab === "invoices" && <InvoicesTab {...{ shop, sups, pos, invs, canEdit, isOwner, run, setMsg, setErr, load }} />}
      {tab === "suppliers" && <SuppliersTab {...{ shop, sups, pos, canEdit, isOwner, run }} />}
      {tab === "log" && <div className={box}><div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Payment log (plain language)</h2><button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm"><Download size={14} />Export CSV</button></div>
        <ul className="divide-y text-sm">{log.map((l) => <li key={l.id} className="py-2"><span className="text-xs text-slate-500">{new Date(l.created_at).toLocaleString("en-IN")}</span><br />{l.message}</li>)}{!log.length && <li className="py-3 text-slate-500">Nothing yet.</li>}</ul></div>}
      {tab === "assistant" && <SupplierAssistant invs={invs} budget={rules?.weekly_budget ?? 0} spent={spent} />}
      {tab === "rules" && <RulesTab {...{ shop, rules, isOwner, run, report, load, setErr, setMsg }} />}
    </div>);
}

type Common = { shop: { id: string } | null; canEdit: boolean; isOwner: boolean; run: (fn: PromiseLike<{ error: { message: string } | null }>, ok?: string) => Promise<boolean> };
function InvoicesTab({ shop, sups, pos, invs, canEdit, isOwner, run, setMsg, setErr, load }: Common & { sups: Sup[]; pos: PO[]; invs: Inv[]; setMsg: (s: string) => void; setErr: (s: string) => void; load: () => void }) {
  const empty = { supplier: "", number: "", amount: "", date: new Date().toISOString().slice(0, 10), po: "", account: "", ifsc: "", note: "", text: "" };
  const [f, setF] = useState(empty); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [file, setFile] = useState<File | null>(null); const [ocrBusy, setOcrBusy] = useState("");
  const set = (k: keyof typeof empty, v: string) => setF({ ...f, [k]: v });
  const fill = (p: Parsed, text: string) => {
    const m = sups.find((x) => text.toLowerCase().includes(x.name.replace(/\s*\(demo\)/i, "").toLowerCase()));
    setF((c) => ({ ...c, supplier: m?.id ?? c.supplier, number: p.invoice_number ?? c.number, amount: p.amount ? String(p.amount) : c.amount, date: p.invoice_date ?? c.date, po: p.po_number ?? c.po, account: p.bank_account ?? c.account, ifsc: p.ifsc ?? c.ifsc }));
  };
  const readText = () => { if (f.text.trim().length < 10) return setErr("Paste the invoice text first."); setErr(""); fill(parseInvoiceText(f.text), f.text); setMsg("Fields filled from the text. Check every field before submitting."); };
  const readPhoto = async () => {
    if (!file) return setErr("Choose a photo or scan first."); setErr(""); setOcrBusy("Reading the image. The first time it downloads language data.");
    try { const { ocrImage } = await import("../lib/ocr"); const text = await ocrImage(file, (p) => setOcrBusy(`Reading the image… ${Math.round(p * 100)}%`)); setF((c) => ({ ...c, text })); fill(parseInvoiceText(text), text); setMsg("Image read. OCR can make mistakes, so check every field."); }
    catch { setErr("Could not read the image. Try a clearer, straighter photo."); }
    setOcrBusy("");
  };
  const b64 = (x: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = () => rej(new Error("read")); r.readAsDataURL(x); });
  const read = async () => {
    setErr(""); if (f.text.trim().length < 10 && !file) return setErr("Paste the invoice text or choose a photo first.");
    if (file && file.size > 4 * 1024 * 1024) return setErr("The image is over 4 MB. Use a smaller photo.");
    const { data, error } = await supabase.functions.invoke("extract-invoice", { body: { text: f.text, image_base64: file ? await b64(file) : undefined, media_type: file?.type } });
    if (error || !data) return setErr("AI reading is not set up yet. Use the free OCR or text reader, or deploy the extract-invoice function (see README).");
    fill({ invoice_number: data.invoice_number ?? null, amount: data.amount ?? null, invoice_date: data.invoice_date ?? null, po_number: data.po_number ?? null, bank_account: data.bank_account ?? null, ifsc: data.ifsc ?? null }, String(data.supplier_name ?? ""));
    setMsg("Fields filled by AI. Check every field before submitting.");
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(""); setMsg(""); if (!shop) return;
    if (!f.supplier || !f.number.trim() || !(Number(f.amount) > 0)) return setErr("Choose a supplier and enter the invoice number and amount.");
    setBusy(true);
    const { data, error } = await supabase.rpc("submit_supplier_invoice", { p_shop: shop.id, p_supplier: f.supplier, p_number: f.number, p_amount: Number(f.amount), p_date: f.date || null, p_po: f.po, p_account: f.account, p_ifsc: f.ifsc, p_note: f.note });
    setBusy(false); if (error) return setErr(error.message);
    const r = data as { status: string; flags: Flag[] }; setMsg(`${LABEL[r.status] ?? r.status}${r.flags.length ? ": " + r.flags.map((x) => x.message).join(" ") : "."}`); setF(empty); setOpen(false); load();
  };
  const supPos = pos.filter((p) => p.supplier_id === f.supplier);
  return (
    <div className="space-y-3">
      {canEdit && <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white"><Plus size={16} />New supplier invoice</button>}
      {open && <form onSubmit={submit} className={`${box} space-y-3`}>
        <details open><summary className="cursor-pointer text-sm font-medium">Read an invoice from a photo, scan or text (Hindi, Marathi, English)</summary>
          <div className="mt-2 space-y-2">
            <input aria-label="Invoice photo or scan" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block text-sm" />
            <textarea aria-label="Invoice text" rows={4} value={f.text} onChange={(e) => set("text", e.target.value)} className={sm} placeholder="Or paste the invoice text here" />
            <div className="flex flex-wrap gap-2 text-sm"><button type="button" onClick={readPhoto} disabled={!!ocrBusy} className="rounded-lg border px-3 py-1.5">Read photo (free OCR)</button><button type="button" onClick={readText} className="rounded-lg border px-3 py-1.5">Read pasted text</button><button type="button" onClick={read} className="rounded-lg border px-3 py-1.5">Read with AI</button></div>
            {ocrBusy && <p className="text-xs text-slate-500">{ocrBusy}</p>}
            <p className="text-xs text-slate-500">Automatic reading can make mistakes. Check every field; the safety rules still decide the payment.</p></div></details>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">Supplier<select value={f.supplier} onChange={(e) => set("supplier", e.target.value)} className={inputCls}><option value="">Choose…</option>{sups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="text-sm font-medium">Invoice number<input value={f.number} onChange={(e) => set("number", e.target.value)} className={inputCls} /></label>
          <label className="text-sm font-medium">Amount (₹)<input inputMode="decimal" value={f.amount} onChange={(e) => set("amount", e.target.value)} className={inputCls} /></label>
          <label className="text-sm font-medium">Invoice date<input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} className={inputCls} /></label>
          <label className="text-sm font-medium">Order number<input list="po-list" value={f.po} onChange={(e) => set("po", e.target.value)} className={inputCls} /><datalist id="po-list">{supPos.map((p) => <option key={p.id} value={p.po_number}>{inr(p.amount)}</option>)}</datalist></label>
          <label className="text-sm font-medium">Bank account on the invoice<input inputMode="numeric" value={f.account} onChange={(e) => set("account", e.target.value)} className={inputCls} /></label>
          <label className="text-sm font-medium">IFSC on the invoice<input value={f.ifsc} onChange={(e) => set("ifsc", e.target.value)} className={inputCls} /></label>
          <label className="text-sm font-medium">Note<input maxLength={300} value={f.note} onChange={(e) => set("note", e.target.value)} className={inputCls} /></label></div>
        <button disabled={busy} className="rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60">{busy ? "Checking…" : "Check and process"}</button>
        <p className="text-xs text-slate-500">The rules check the order, amount, bank details, duplicates, weekly budget and cash buffer. Clean invoices are paid in test mode automatically.</p></form>}
      <ul className="space-y-2">{invs.map((i) => (
        <li key={i.id} className={box}><div className="flex flex-wrap items-center justify-between gap-2"><b>{i.invoice_number} · {i.suppliers?.name}</b><span className={`rounded-full px-2 py-0.5 text-xs ${BADGE[i.status]}`}>{LABEL[i.status] ?? i.status}</span></div>
          <p className="text-sm text-slate-600">{inr(i.amount)}{i.invoice_date ? ` · ${i.invoice_date}` : ""}</p>
          {i.flags.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-orange-800">{i.flags.map((x) => <li key={x.code}>{x.message}</li>)}</ul>}
          {(i.status === "needs_approval" || i.status === "budget_stop") && <div className="mt-2 flex flex-wrap gap-2 text-sm">
            {i.status === "needs_approval" && isOwner && <button onClick={() => { const bank = i.flags.some((x) => x.code === "bank_details_changed" || x.code === "no_bank_on_file"); if (confirm(bank ? "Have you confirmed these new bank details with the supplier by phone? Approving will accept them and pay in test mode." : `Approve and pay ${inr(i.amount)} in test mode?`)) run(supabase.rpc("approve_supplier_invoice", { p_invoice: i.id, p_accept_new_bank: bank }), "Approved and paid in test mode."); }} className="rounded-lg bg-green-600 px-3 py-1.5 font-medium text-white">Approve and pay</button>}
            <button onClick={() => run(supabase.rpc("recheck_supplier_invoice", { p_invoice: i.id }), "Checked again.")} className="rounded-lg border px-3 py-1.5">Check again</button>
            {canEdit && <button onClick={() => run(supabase.rpc("reject_supplier_invoice", { p_invoice: i.id, p_reason: prompt("Reason (optional)") ?? "" }))} className="rounded-lg border px-3 py-1.5 text-red-600">Reject</button>}</div>}
        </li>))}{!invs.length && <li className="text-sm text-slate-500">No supplier invoices yet. Add suppliers and orders first, or load the demo week under Rules and report.</li>}</ul>
    </div>);
}

function SuppliersTab({ shop, sups, pos, canEdit, isOwner, run }: Common & { sups: Sup[]; pos: PO[] }) {
  const [s, setS] = useState({ id: "", name: "", phone: "", account: "", ifsc: "", upi: "" }); const [p, setP] = useState({ supplier: "", number: "", amount: "", desc: "" });
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`${box} space-y-3`}><h2 className="font-semibold">Suppliers</h2>
        <ul className="divide-y text-sm">{sups.map((x) => <li key={x.id} className="flex items-center justify-between py-2"><span>{x.name}<span className="block text-xs text-slate-500">{x.account_no ? `A/c ••••${x.account_no.slice(-4)} · ${x.ifsc ?? ""}` : "No bank details"}</span></span>
          {canEdit && <button onClick={() => setS({ id: x.id, name: x.name, phone: x.phone ?? "", account: x.account_no ?? "", ifsc: x.ifsc ?? "", upi: x.upi_id ?? "" })} className="text-brand">Edit</button>}</li>)}{!sups.length && <li className="py-2 text-slate-500">No suppliers yet.</li>}</ul>
        {canEdit && <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (!shop) return; const ok = await run(supabase.rpc("save_supplier", { p_shop: shop.id, p_id: s.id || null, p_name: s.name, p_phone: s.phone, p_account: s.account, p_ifsc: s.ifsc, p_upi: s.upi }), "Supplier saved."); if (ok) setS({ id: "", name: "", phone: "", account: "", ifsc: "", upi: "" }); }}>
          <h3 className="text-sm font-medium">{s.id ? "Edit supplier" : "Add supplier"}</h3>
          <input aria-label="Supplier name" placeholder="Name" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} className={sm} />
          <input aria-label="Phone" placeholder="Phone (optional)" value={s.phone} onChange={(e) => setS({ ...s, phone: e.target.value })} className={sm} />
          <input aria-label="Bank account" placeholder="Bank account (test data only)" inputMode="numeric" disabled={!!s.id && !isOwner} value={s.account} onChange={(e) => setS({ ...s, account: e.target.value })} className={sm} />
          <input aria-label="IFSC" placeholder="IFSC" disabled={!!s.id && !isOwner} value={s.ifsc} onChange={(e) => setS({ ...s, ifsc: e.target.value })} className={sm} />
          <div className="flex gap-2"><button className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">Save</button>{s.id && <button type="button" onClick={() => setS({ id: "", name: "", phone: "", account: "", ifsc: "", upi: "" })} className="text-sm">Cancel</button>}</div>
          <p className="text-xs text-slate-500">Only the owner can change bank details.</p></form>}</section>
      <section className={`${box} space-y-3`}><h2 className="font-semibold">Purchase orders</h2>
        <ul className="divide-y text-sm">{pos.map((x) => <li key={x.id} className="flex justify-between py-2"><span>{x.po_number}<span className="block text-xs text-slate-500">{sups.find((y) => y.id === x.supplier_id)?.name}</span></span><b>{inr(x.amount)}</b></li>)}{!pos.length && <li className="py-2 text-slate-500">No orders yet.</li>}</ul>
        {canEdit && <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (!shop) return; const ok = await run(supabase.rpc("create_purchase_order", { p_shop: shop.id, p_supplier: p.supplier, p_number: p.number, p_amount: Number(p.amount), p_desc: p.desc }), "Order added."); if (ok) setP({ supplier: "", number: "", amount: "", desc: "" }); }}>
          <h3 className="text-sm font-medium">Add purchase order</h3>
          <select aria-label="Supplier" value={p.supplier} onChange={(e) => setP({ ...p, supplier: e.target.value })} className={sm}><option value="">Supplier…</option>{sups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <input aria-label="Order number" placeholder="Order number" value={p.number} onChange={(e) => setP({ ...p, number: e.target.value })} className={sm} />
          <input aria-label="Order amount" placeholder="Amount ₹" inputMode="decimal" value={p.amount} onChange={(e) => setP({ ...p, amount: e.target.value })} className={sm} />
          <input aria-label="Description" placeholder="Description (optional)" value={p.desc} onChange={(e) => setP({ ...p, desc: e.target.value })} className={sm} />
          <button className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">Add order</button></form>}</section>
    </div>);
}

function RulesTab({ shop, rules, isOwner, run, report, load, setErr, setMsg }: { shop: { id: string } | null; rules: Rules | null; isOwner: boolean; run: Common["run"]; report: Record<string, number>; load: () => void; setErr: (s: string) => void; setMsg: (s: string) => void }) {
  const [r, setR] = useState({ budget: "", cash: "", buffer: "", tol: "" });
  useEffect(() => { if (rules) setR({ budget: String(rules.weekly_budget), cash: rules.cash_balance === null ? "" : String(rules.cash_balance), buffer: String(rules.cash_buffer), tol: String(rules.amount_tolerance_pct) }); }, [rules]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); if (!shop) return; setErr(""); const b = Number(r.budget), buf = Number(r.buffer), t = Number(r.tol), c = r.cash === "" ? null : Number(r.cash);
    if (!(b >= 0) || !(buf >= 0) || !(t >= 0 && t <= 20) || (c !== null && !(c >= 0))) return setErr("Check the numbers: amounts cannot be negative and tolerance is 0 to 20%.");
    await run(supabase.from("shop_settings").update({ weekly_budget: b, cash_balance: c, cash_buffer: buf, amount_tolerance_pct: t }).eq("shop_id", shop.id), "Rules saved. Use Check again on held invoices.");
  };
  const f = (k: keyof typeof r, label: string) => <label className="text-sm font-medium">{label}<input inputMode="decimal" disabled={!isOwner} value={r[k]} onChange={(e) => setR({ ...r, [k]: e.target.value })} className={`${inputCls} disabled:bg-slate-100`} /></label>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <form onSubmit={save} className={`${box} space-y-3`}><h2 className="font-semibold">Payment rules</h2>{f("budget", "Weekly supplier budget (₹)")}{f("cash", "Cash in hand (₹, optional)")}{f("buffer", "Cash safety buffer (₹)")}{f("tol", "Allowed amount difference from the order (%)")}
        {isOwner ? <button className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">Save rules</button> : <p className="text-xs text-slate-500">Only the owner can change rules.</p>}</form>
      <section className={`${box} space-y-2 text-sm`}><h2 className="font-semibold">Report</h2>
        {([["Invoices processed", report.total], ["Paid (test mode)", report.paid], ["Duplicates blocked", report.dup], ["Changed bank details held", report.bank], ["Wrong amounts flagged", report.amt], ["Weekly budget stops", report.budget], ["Waiting for approval", report.waiting]] as const).map(([a, b]) => <div key={a} className="flex justify-between"><span className="text-slate-600">{a}</span><b>{b}</b></div>)}
        <p className={report.violations ? "font-medium text-red-600" : "text-green-700"}>{report.violations ? `${report.violations} flagged invoice(s) were paid without owner approval.` : "Approval rules: every flagged invoice that was paid had owner approval."}</p>
        <p>{report.demoN ? `Demo week accuracy: ${report.demoOk} of ${report.demoN} outcomes matched the expected result.` : "Load the demo week to measure accuracy against known outcomes."}</p>
        <p className="text-xs text-slate-500">A manual baseline is not measured here: compare these counts with how many of the same invoices a person catches by hand.</p>
        {isOwner && <div className="flex flex-wrap gap-2 pt-2"><button onClick={() => { if (confirm("Load the synthetic demo week? It sets the weekly budget to ₹40,000.")) { setMsg(""); run(supabase.rpc("seed_demo_week", { p_shop: shop!.id }), "Demo week loaded."); } }} className="rounded-lg border px-3 py-2">Load demo week</button>
          <button onClick={() => confirm("Remove all demo suppliers, orders, invoices and log entries?") && run(supabase.rpc("clear_demo_data", { p_shop: shop!.id }), "Demo data cleared.").then(load)} className="rounded-lg border px-3 py-2 text-red-600">Clear demo data</button></div>}</section>
    </div>);
}
