import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Plus, ReceiptText, TriangleAlert } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { inr } from "../lib/demoData";
import ShopQr from "../components/ShopQr";
import { useTick } from "../lib/useTick";
import { statusCls } from "./Sales";

type Inv = { id: string; invoice_number: string; customer_name: string | null; total: number; created_at: string; payment_status: string };
type P = { name: string; min_stock: number; inventory: { quantity: number } | { quantity: number }[] | null };
const day = (x: string | Date) => new Date(x).toLocaleDateString("en-CA");
const qty = (p: P) => Number((Array.isArray(p.inventory) ? p.inventory[0]?.quantity : p.inventory?.quantity) ?? 0);

export default function Dashboard() {
  const { shop } = useAuth(); const tick = useTick(15000);
  const [inv, setInv] = useState<Inv[]>([]); const [prods, setProds] = useState<P[]>([]); const [cust, setCust] = useState(0); const [top, setTop] = useState<[string, number][]>([]);
  useEffect(() => {
    if (!shop) return;
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    (async () => {
      const [i, p, c, t] = await Promise.all([
        supabase.from("invoices").select("id,invoice_number,customer_name,total,created_at,payment_status").eq("shop_id", shop.id).gte("created_at", since).order("created_at", { ascending: false }),
        supabase.from("products").select("name,min_stock,inventory(quantity)").eq("shop_id", shop.id).eq("status", "active"),
        supabase.from("customers").select("id", { count: "exact", head: true }).eq("shop_id", shop.id),
        supabase.from("invoice_items").select("name,quantity").eq("shop_id", shop.id).limit(2000)]);
      setInv((i.data ?? []) as Inv[]); setProds((p.data ?? []) as unknown as P[]); setCust(c.count ?? 0);
      const m = new Map<string, number>(); (t.data ?? []).forEach((r) => m.set(r.name, (m.get(r.name) ?? 0) + Number(r.quantity)));
      setTop([...m].sort((a, b) => b[1] - a[1]).slice(0, 5));
    })();
  }, [shop?.id, tick]);
  const valid = inv.filter((x) => x.payment_status !== "cancelled" && x.payment_status !== "failed");
  const today = valid.filter((x) => day(x.created_at) === day(new Date()));
  const days = Array.from({ length: 7 }, (_, k) => day(new Date(Date.now() - (6 - k) * 864e5)));
  const week = days.map((d) => ({ d: d.slice(5), v: valid.filter((x) => day(x.created_at) === d).reduce((s, x) => s + x.total, 0) }));
  const out = prods.filter((p) => qty(p) <= 0), low = prods.filter((p) => qty(p) > 0 && qty(p) <= p.min_stock);
  const cards: [string, string, string][] = [["Today's sales", inr(today.reduce((s, x) => s + x.total, 0)), ""], ["Bills today", String(today.length), ""], ["Products", String(prods.length), ""],
    ["Customers", String(cust), ""], ["Low stock", String(low.length), "text-orange-600"], ["Out of stock", String(out.length), "text-red-600"]];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-bold">Dashboard</h1>
        <div className="flex gap-2"><Link to="/billing" className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white"><ReceiptText size={16} />New bill</Link>
          <Link to="/products" className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-medium"><Plus size={16} />Add product</Link></div></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">{cards.map(([l, v, c]) => <div key={l} className="rounded-xl border bg-white p-4 shadow-sm"><div className="text-xs text-slate-500">{l}</div><div className={`mt-1 text-2xl font-bold ${c}`}>{v}</div></div>)}</div>
      <ShopQr />
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border bg-white p-4 shadow-sm lg:col-span-2"><h2 className="mb-3 font-semibold">Sales, last 7 days</h2>
          <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={week}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="d" /><YAxis width={50} /><Tooltip formatter={(v: number) => inr(v)} /><Bar dataKey="v" name="Sales" fill="#2563eb" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
        <section className="rounded-xl border bg-white p-4 shadow-sm"><h2 className="mb-3 flex items-center gap-2 font-semibold"><TriangleAlert size={16} className="text-orange-500" />Stock alerts</h2>
          <ul className="space-y-2 text-sm">{[...out, ...low].map((p) => <li key={p.name} className="flex justify-between"><span>{p.name}</span><span className={qty(p) <= 0 ? "font-medium text-red-600" : "font-medium text-orange-600"}>{qty(p) <= 0 ? "Out of stock" : `${qty(p)} left`}</span></li>)}
            {!out.length && !low.length && <li className="text-slate-500">All products are in stock.</li>}</ul></section>
        <section className="rounded-xl border bg-white p-4 shadow-sm lg:col-span-2"><h2 className="mb-3 font-semibold">Recent transactions</h2>
          <div className="overflow-x-auto"><table className="w-full text-sm"><tbody>{inv.slice(0, 5).map((r) => <tr key={r.id} className="border-t"><td className="py-2"><Link className="font-medium text-brand" to={`/invoice/${r.id}`}>{r.invoice_number}</Link></td><td>{r.customer_name ?? "Walk-in"}</td><td className="text-right">{inr(r.total)}</td>
            <td className="pl-3 text-right"><span className={`rounded-full px-2 py-0.5 text-xs ${statusCls[r.payment_status]}`}>{r.payment_status}</span></td></tr>)}
            {!inv.length && <tr><td className="py-4 text-slate-500">No bills yet.</td></tr>}</tbody></table></div></section>
        <section className="rounded-xl border bg-white p-4 shadow-sm"><h2 className="mb-3 font-semibold">Top-selling products</h2>
          <ul className="space-y-2 text-sm">{top.map(([n, q]) => <li key={n} className="flex justify-between"><span>{n}</span><span className="text-slate-500">{q} sold</span></li>)}{!top.length && <li className="text-slate-500">No sales yet.</li>}</ul></section>
      </div>
    </div>);
}
