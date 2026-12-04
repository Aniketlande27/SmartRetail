import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { useTick } from "../lib/useTick";
import { inr } from "../lib/demoData";

type Inv = { id: string; invoice_number: string; customer_name: string | null; created_at: string; total: number; payment_method: string; payment_status: string };
export const statusCls: Record<string, string> = { paid: "bg-green-100 text-green-700", pending: "bg-orange-100 text-orange-700", partial: "bg-blue-100 text-blue-700", failed: "bg-red-100 text-red-700", cancelled: "bg-slate-100 text-slate-600" };

export default function Sales() {
  const { shop } = useAuth(); const tick = useTick(15000);
  const [rows, setRows] = useState<Inv[]>([]); const [q, setQ] = useState(""); const [st, setSt] = useState("all"); const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [err, setErr] = useState("");
  useEffect(() => {
    if (!shop) return;
    supabase.from("invoices").select("id,invoice_number,customer_name,created_at,total,payment_method,payment_status").eq("shop_id", shop.id).order("created_at", { ascending: false }).limit(500)
      .then(({ data, error }) => { if (error) setErr(error.message); else setRows(data as Inv[]); });
  }, [shop?.id, tick]);
  const shown = useMemo(() => rows.filter((r) => {
    const d = r.created_at.slice(0, 10), t = q.trim().toLowerCase();
    return (st === "all" || r.payment_status === st) && (!from || d >= from) && (!to || d <= to) && (!t || r.invoice_number.toLowerCase().includes(t) || (r.customer_name ?? "").toLowerCase().includes(t));
  }), [rows, q, st, from, to]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Sales History</h1>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400" aria-hidden />
          <input aria-label="Search invoices" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Invoice number or customer" className="w-full rounded-lg border bg-white py-2.5 pl-9 pr-3 text-sm" /></div>
        <select aria-label="Payment status" value={st} onChange={(e) => setSt(e.target.value)} className="rounded-lg border bg-white px-3 text-sm">
          <option value="all">All statuses</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="partial">Partially paid</option></select>
        <input aria-label="From date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border bg-white px-3 py-2 text-sm" />
        <input aria-label="To date" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border bg-white px-3 py-2 text-sm" />
      </div>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <div className="overflow-x-auto rounded-xl border bg-white shadow-sm"><table className="w-full min-w-[640px] text-sm">
        <thead className="text-left text-xs text-slate-500"><tr><th className="p-3">Invoice</th><th>Customer</th><th>Date</th><th className="text-right">Total</th><th>Method</th><th>Status</th></tr></thead>
        <tbody>{shown.map((r) => (
          <tr key={r.id} className="border-t"><td className="p-3"><Link className="font-medium text-brand" to={`/invoice/${r.id}`}>{r.invoice_number}</Link></td>
            <td>{r.customer_name ?? "Walk-in"}</td><td>{new Date(r.created_at).toLocaleString("en-IN")}</td><td className="text-right">{inr(r.total)}</td><td>{r.payment_method}</td>
            <td><span className={`rounded-full px-2 py-0.5 text-xs ${statusCls[r.payment_status]}`}>{r.payment_status}</span></td></tr>))}
          {!shown.length && <tr><td colSpan={6} className="p-8 text-center text-slate-500">No invoices found.</td></tr>}</tbody></table></div>
      <p className="text-xs text-slate-500">Open an invoice to print it or save it as PDF.</p>
    </div>);
}
