import { useCallback, useEffect, useMemo, useState } from "react";
import { History, Minus, Plus, Search, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { useTick } from "../lib/useTick";
import { inr } from "../lib/demoData";
import { inputCls } from "./auth/AuthShell";

type Row = { id: string; name: string; unit: string; min_stock: number; purchase_price: number; selling_price: number; inventory: { quantity: number } | { quantity: number }[] | null };
type Move = { id: string; change: number; reason: string; created_at: string; products: { name: string } | null };
const qty = (r: Row) => Number((Array.isArray(r.inventory) ? r.inventory[0]?.quantity : r.inventory?.quantity) ?? 0);
const st = (r: Row) => (qty(r) <= 0 ? "out" : qty(r) <= r.min_stock ? "low" : "ok");
const ADD = ["Purchase / restock", "Customer return", "Stock count correction"];
const REDUCE = ["Damaged", "Expired", "Lost / theft", "Stock count correction"];
const badge = { ok: "bg-green-100 text-green-700", low: "bg-orange-100 text-orange-700", out: "bg-red-100 text-red-700" } as const;
const label = { ok: "In stock", low: "Low stock", out: "Out of stock" } as const;

export default function Inventory() {
  const { shop } = useAuth(); const tick = useTick(15000);
  const [rows, setRows] = useState<Row[]>([]); const [moves, setMoves] = useState<Move[]>([]);
  const [q, setQ] = useState(""); const [f, setF] = useState("all"); const [tab, setTab] = useState<"stock" | "history">("stock");
  const [adj, setAdj] = useState<{ row: Row; dir: 1 | -1 } | null>(null); const [msg, setMsg] = useState("");
  const canAdjust = shop?.role === "owner" || shop?.role === "manager";

  const load = useCallback(async () => {
    if (!shop) return;
    const [p, m] = await Promise.all([
      supabase.from("products").select("id,name,unit,min_stock,purchase_price,selling_price,inventory(quantity)").eq("shop_id", shop.id).eq("status", "active").order("name"),
      supabase.from("stock_movements").select("id,change,reason,created_at,products(name)").eq("shop_id", shop.id).order("created_at", { ascending: false }).limit(100)]);
    if (p.error) setMsg(p.error.message); else setRows(p.data as unknown as Row[]);
    if (m.data) setMoves(m.data as unknown as Move[]);
  }, [shop?.id]);
  useEffect(() => { load(); }, [load, tick]);

  const shown = useMemo(() => rows.filter((r) => (f === "all" || st(r) === f) && (!q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase()))), [rows, q, f]);
  const cost = rows.reduce((s, r) => s + qty(r) * r.purchase_price, 0);
  const retail = rows.reduce((s, r) => s + qty(r) * r.selling_price, 0);
  const cnt = (k: string) => rows.filter((r) => st(r) === k).length;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Inventory</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Stock value (cost)", inr(Math.round(cost)), ""], ["Stock value (retail)", inr(Math.round(retail)), ""], ["Low stock", cnt("low"), "text-orange-600"], ["Out of stock", cnt("out"), "text-red-600"]].map(([l, v, c]) => (
          <div key={l as string} className="rounded-xl border bg-white p-4 shadow-sm"><div className="text-xs text-slate-500">{l}</div><div className={`mt-1 text-2xl font-bold ${c}`}>{v}</div></div>))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border bg-white p-1 text-sm">
          {(["stock", "history"] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`rounded-md px-3 py-1.5 ${tab === t ? "bg-brand text-white" : ""}`}>{t === "stock" ? "Stock" : "Movement history"}</button>)}</div>
        {tab === "stock" && <>
          <div className="relative min-w-[180px] flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400" aria-hidden />
            <input aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" className="w-full rounded-lg border bg-white py-2.5 pl-9 pr-3 text-sm" /></div>
          <select aria-label="Stock status" value={f} onChange={(e) => setF(e.target.value)} className="rounded-lg border bg-white px-3 py-2.5 text-sm">
            <option value="all">All</option><option value="ok">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option></select></>}
      </div>
      {msg && <p role="alert" className="text-sm text-red-600">{msg}</p>}
      {!canAdjust && <p className="text-sm text-slate-500">Only owners and managers can adjust stock.</p>}
      <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
        {tab === "stock" ? (
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-slate-500"><tr><th className="p-3">Product</th><th className="text-right">Quantity</th><th className="text-right">Minimum</th><th className="text-right">Value (cost)</th><th>Status</th><th /></tr></thead>
            <tbody>{shown.map((r) => (
              <tr key={r.id} className="border-t"><td className="p-3 font-medium">{r.name}</td>
                <td className="text-right">{qty(r)} {r.unit}</td><td className="text-right">{r.min_stock}</td><td className="text-right">{inr(Math.round(qty(r) * r.purchase_price))}</td>
                <td><span className={`rounded-full px-2 py-0.5 text-xs ${badge[st(r)]}`}>{label[st(r)]}</span></td>
                <td className="whitespace-nowrap p-3 text-right">{canAdjust && <>
                  <button aria-label={`Add stock to ${r.name}`} onClick={() => setAdj({ row: r, dir: 1 })} className="rounded p-2 hover:bg-slate-100"><Plus size={16} /></button>
                  <button aria-label={`Reduce stock of ${r.name}`} onClick={() => setAdj({ row: r, dir: -1 })} className="rounded p-2 hover:bg-slate-100"><Minus size={16} /></button></>}</td></tr>))}
              {!shown.length && <tr><td colSpan={6} className="p-8 text-center text-slate-500">No products found. Add products on the Products page first.</td></tr>}</tbody></table>
        ) : (
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-slate-500"><tr><th className="p-3">Date</th><th>Product</th><th className="text-right">Change</th><th className="pl-4">Reason</th></tr></thead>
            <tbody>{moves.map((m) => (
              <tr key={m.id} className="border-t"><td className="p-3 whitespace-nowrap">{new Date(m.created_at).toLocaleString("en-IN")}</td><td>{m.products?.name}</td>
                <td className={`text-right font-medium ${m.change > 0 ? "text-green-600" : "text-red-600"}`}>{m.change > 0 ? "+" : ""}{m.change}</td><td className="pl-4">{m.reason}</td></tr>))}
              {!moves.length && <tr><td colSpan={4} className="p-8 text-center text-slate-500"><History className="mx-auto mb-2" size={20} />No stock movements yet.</td></tr>}</tbody></table>)}
      </div>
      {adj && shop && <AdjustModal shopId={shop.id} row={adj.row} dir={adj.dir} onClose={() => setAdj(null)} onDone={() => { setAdj(null); load(); }} />}
    </div>);
}

function AdjustModal({ shopId, row, dir, onClose, onDone }: { shopId: string; row: Row; dir: 1 | -1; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState(""); const [reason, setReason] = useState((dir === 1 ? ADD : REDUCE)[0]); const [note, setNote] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    if (!/^\d+(\.\d{1,3})?$/.test(amount) || Number(amount) <= 0) return setErr("Enter a quantity greater than 0.");
    if (dir === -1 && Number(amount) > qty(row)) return setErr(`Only ${qty(row)} ${row.unit} in stock.`);
    setBusy(true);
    const { error } = await supabase.rpc("adjust_stock", { p_shop: shopId, p_product: row.id, p_change: dir * Number(amount), p_reason: reason, p_note: note });
    setBusy(false); if (error) setErr(error.message); else onDone();
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/40 p-4" role="dialog" aria-modal="true" aria-label="Adjust stock">
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between"><h2 className="font-bold">{dir === 1 ? "Add stock" : "Reduce stock"}: {row.name}</h2><button type="button" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
        <p className="text-sm text-slate-500">Current: {qty(row)} {row.unit}</p>
        <label className="block text-sm font-medium">Quantity ({row.unit})<input inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} /></label>
        <label className="block text-sm font-medium">Reason<select value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls}>{(dir === 1 ? ADD : REDUCE).map((r) => <option key={r}>{r}</option>)}</select></label>
        <label className="block text-sm font-medium">Note (optional)<input maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} /></label>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-brand py-2.5 text-sm font-medium text-white disabled:opacity-60">{busy ? "Saving…" : "Save"}</button>
      </form>
    </div>);
}
