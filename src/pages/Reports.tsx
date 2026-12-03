import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { inr } from "../lib/demoData";

type Inv = { total: number; created_at: string; payment_method: string; payment_status: string };
type It = { name: string; quantity: number; gst_rate: number; line_total: number; tax_amount: number };
type P = { name: string; min_stock: number; purchase_price: number; inventory: { quantity: number } | { quantity: number }[] | null };
const qty = (p: P) => Number((Array.isArray(p.inventory) ? p.inventory[0]?.quantity : p.inventory?.quantity) ?? 0);
const ymd = (d: Date) => d.toLocaleDateString("en-CA");

export default function Reports() {
  const { shop } = useAuth();
  const [from, setFrom] = useState(ymd(new Date(Date.now() - 29 * 864e5))); const [to, setTo] = useState(ymd(new Date()));
  const [inv, setInv] = useState<Inv[]>([]); const [items, setItems] = useState<It[]>([]); const [prods, setProds] = useState<P[]>([]); const [err, setErr] = useState("");
  useEffect(() => {
    if (!shop || !from || !to || from > to) return;
    const a = new Date(`${from}T00:00:00`).toISOString(), b = new Date(`${to}T23:59:59.999`).toISOString();
    (async () => {
      const [i, t, p] = await Promise.all([
        supabase.from("invoices").select("total,created_at,payment_method,payment_status").eq("shop_id", shop.id).gte("created_at", a).lte("created_at", b).in("payment_status", ["paid", "pending", "partial"]),
        supabase.from("invoice_items").select("name,quantity,gst_rate,line_total,tax_amount,invoices!inner(created_at,payment_status)").eq("shop_id", shop.id).gte("invoices.created_at", a).lte("invoices.created_at", b).in("invoices.payment_status", ["paid", "pending", "partial"]),
        supabase.from("products").select("name,min_stock,purchase_price,inventory(quantity)").eq("shop_id", shop.id).eq("status", "active")]);
      setErr(i.error?.message ?? t.error?.message ?? p.error?.message ?? "");
      setInv((i.data ?? []) as Inv[]); setItems((t.data ?? []) as unknown as It[]); setProds((p.data ?? []) as unknown as P[]);
    })();
  }, [shop?.id, from, to]);
  const rev = inv.reduce((s, x) => s + x.total, 0);
  const daily = new Map<string, number>(); inv.forEach((x) => { const d = ymd(new Date(x.created_at)); daily.set(d, (daily.get(d) ?? 0) + x.total); });
  const chart = [...daily].sort().map(([d, v]) => ({ d: d.slice(5), v }));
  const byMethod = new Map<string, number>(); inv.forEach((x) => byMethod.set(x.payment_method, (byMethod.get(x.payment_method) ?? 0) + x.total));
  const top = new Map<string, number>(); items.forEach((x) => top.set(x.name, (top.get(x.name) ?? 0) + Number(x.quantity)));
  const gst = new Map<number, { taxable: number; tax: number }>(); items.forEach((x) => { const g = gst.get(x.gst_rate) ?? { taxable: 0, tax: 0 }; g.taxable += x.line_total - x.tax_amount; g.tax += x.tax_amount; gst.set(x.gst_rate, g); });
  const valuation = prods.reduce((s, p) => s + qty(p) * p.purchase_price, 0); const low = prods.filter((p) => qty(p) <= p.min_stock);
  const box = "rounded-xl border bg-white p-4 shadow-sm";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-bold">Reports</h1>
        <div className="flex items-center gap-2 text-sm"><input aria-label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border bg-white px-3 py-2" />to
          <input aria-label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border bg-white px-3 py-2" /></div></div>
      {from > to && <p role="alert" className="text-sm text-red-600">The start date must be before the end date.</p>}{err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <p className="text-xs text-slate-500">Totals include paid, pending and partly paid bills; cancelled and failed bills are excluded.</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Total revenue", inr(rev)], ["Transactions", String(inv.length)], ["Inventory value (cost)", inr(Math.round(valuation))], ["Low / out of stock", String(low.length)]].map(([l, v]) => <div key={l} className={box}><div className="text-xs text-slate-500">{l}</div><div className="mt-1 text-2xl font-bold">{v}</div></div>)}</div>
      <section className={box}><h2 className="mb-3 font-semibold">Daily sales</h2><div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="d" /><YAxis width={55} /><Tooltip formatter={(v: number) => inr(v)} /><Bar dataKey="v" name="Sales" fill="#2563eb" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
      <div className="grid gap-4 md:grid-cols-2">
        <section className={box}><h2 className="mb-2 font-semibold">Top-selling products</h2><ul className="text-sm">{[...top].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, q]) => <li key={n} className="flex justify-between py-1"><span>{n}</span><span>{q}</span></li>)}{!top.size && <li className="text-slate-500">No sales in this period.</li>}</ul></section>
        <section className={box}><h2 className="mb-2 font-semibold">Payment methods</h2><ul className="text-sm">{[...byMethod].map(([m, v]) => <li key={m} className="flex justify-between py-1"><span>{m}</span><span>{inr(v)}</span></li>)}{!byMethod.size && <li className="text-slate-500">No sales in this period.</li>}</ul></section>
        <section className={box}><h2 className="mb-2 font-semibold">GST summary</h2><table className="w-full text-sm"><thead className="text-left text-xs text-slate-500"><tr><th>Rate</th><th className="text-right">Taxable</th><th className="text-right">GST</th></tr></thead>
          <tbody>{[...gst].sort((a, b) => a[0] - b[0]).map(([r, g]) => <tr key={r} className="border-t"><td className="py-1">{r}%</td><td className="text-right">{inr(Math.round(g.taxable * 100) / 100)}</td><td className="text-right">{inr(Math.round(g.tax * 100) / 100)}</td></tr>)}</tbody></table></section>
        <section className={box}><h2 className="mb-2 font-semibold">Low-stock products</h2><ul className="text-sm">{low.map((p) => <li key={p.name} className="flex justify-between py-1"><span>{p.name}</span><span className="text-orange-600">{qty(p)} left</span></li>)}{!low.length && <li className="text-slate-500">None.</li>}</ul></section>
      </div>
    </div>);
}
