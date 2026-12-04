import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { inr } from "../lib/demoData";
import { useTick } from "../lib/useTick";

type Due = { id: string; invoice_number: string; customer_name: string | null; total: number; amount_paid: number; payment_method: string; created_at: string };
type Pay = { id: string; amount: number; provider: string; status: string; created_at: string; invoices: { invoice_number: string } | null };
export default function Payments() {
  const { shop } = useAuth(); const tick = useTick(15000); const can = shop?.role === "owner" || shop?.role === "manager";
  const [due, setDue] = useState<Due[]>([]); const [pays, setPays] = useState<Pay[]>([]); const [upi, setUpi] = useState<string | null>(null); const [err, setErr] = useState("");
  const load = useCallback(async () => {
    if (!shop) return;
    const [d, p, s] = await Promise.all([
      supabase.from("invoices").select("id,invoice_number,customer_name,total,amount_paid,payment_method,created_at").eq("shop_id", shop.id).in("payment_status", ["pending", "partial"]).order("created_at", { ascending: false }),
      supabase.from("payments").select("id,amount,provider,status,created_at,invoices(invoice_number)").eq("shop_id", shop.id).order("created_at", { ascending: false }).limit(100),
      supabase.from("shops").select("upi_id").eq("id", shop.id).maybeSingle()]);
    setDue((d.data ?? []) as Due[]); setPays((p.data ?? []) as unknown as Pay[]); setUpi(s.data?.upi_id ?? null);
  }, [shop?.id]);
  useEffect(() => { load(); }, [load, tick]);
  const record = async (i: Due) => {
    const bal = i.total - i.amount_paid; const v = prompt(`Amount received for ${i.invoice_number} (balance ${inr(bal)})`, String(bal)); if (v === null) return;
    const { error } = await supabase.rpc("record_manual_payment", { p_invoice: i.id, p_amount: Number(v) }); setErr(error?.message ?? ""); load();
  };
  const box = "rounded-xl border bg-white p-4 shadow-sm";
  return (
    <div className="space-y-4"><h1 className="text-xl font-bold">Payments</h1>
      <div className="grid gap-3 md:grid-cols-2">
        <div className={box}><div className="text-xs text-slate-500">Your UPI ID (shown to staff and customers)</div><div className="mt-1 font-semibold">{upi ?? "Not set"}</div>{!upi && <Link to="/settings" className="text-sm text-brand">Add it in Settings</Link>}</div>
        <div className={box}><div className="text-xs text-slate-500">Payment gateway</div><div className="mt-1 font-semibold">Not connected</div><p className="text-xs text-slate-500">Until it is connected, you confirm UPI payments yourself after checking your UPI app.</p></div></div>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <section className={box}><h2 className="mb-2 font-semibold">Waiting for payment ({due.length})</h2>
        <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><tbody>{due.map((i) => (
          <tr key={i.id} className="border-t"><td className="py-2"><Link className="font-medium text-brand" to={`/invoice/${i.id}`}>{i.invoice_number}</Link></td><td>{i.customer_name ?? "Walk-in"}</td><td>{i.payment_method}</td>
            <td className="text-right">{inr(i.total - i.amount_paid)} due</td><td className="text-right">{can && <button onClick={() => record(i)} className="rounded-lg border px-3 py-1.5">Record payment</button>}</td></tr>))}
          {!due.length && <tr><td className="py-3 text-slate-500">Nothing is waiting for payment.</td></tr>}</tbody></table></div></section>
      <section className={box}><h2 className="mb-2 font-semibold">Payment history</h2>
        <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><tbody>{pays.map((p) => (
          <tr key={p.id} className="border-t"><td className="py-2">{p.invoices?.invoice_number}</td><td>{new Date(p.created_at).toLocaleString("en-IN")}</td><td>{p.provider}</td><td className="text-right">{inr(p.amount)}</td>
            <td className="text-right"><span className={`rounded-full px-2 py-0.5 text-xs ${p.status === "success" ? "bg-green-100 text-green-700" : p.status === "failed" ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-700"}`}>{p.status}</span></td></tr>))}
          {!pays.length && <tr><td className="py-3 text-slate-500">No payments yet.</td></tr>}</tbody></table></div></section>
    </div>);
}
