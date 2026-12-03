import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { inr } from "../lib/demoData";

type O = { id: string; items: { name: string; quantity: number }[]; total: number; payment_method: string; customer_name: string | null; customer_mobile: string | null; status: string; reject_reason: string | null; created_at: string };
export default function Orders() {
  const { shop } = useAuth(); const [rows, setRows] = useState<O[]>([]); const [err, setErr] = useState(""); const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    if (!shop) return;
    const { data } = await supabase.from("customer_orders").select("id,items,total,payment_method,customer_name,customer_mobile,status,reject_reason,created_at").eq("shop_id", shop.id).order("created_at", { ascending: false }).limit(50);
    if (data) setRows(data as O[]);
  }, [shop?.id]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  const act = async (id: string, fn: () => PromiseLike<{ error: { message: string } | null }>) => { setBusy(id); setErr(""); const { error } = await fn(); setBusy(""); if (error) setErr(error.message); load(); };
  const pending = rows.filter((r) => r.status === "pending");
  const card = (r: O) => (
    <li key={r.id} className="rounded-xl border bg-white p-4 shadow-sm"><div className="flex flex-wrap justify-between gap-2"><b>{inr(r.total)} · {r.payment_method === "upi" ? "UPI (customer says paid)" : "Cash at counter"}</b><span className="text-xs text-slate-500">{new Date(r.created_at).toLocaleTimeString("en-IN")}</span></div>
      <p className="text-sm text-slate-600">{r.customer_name ?? "Customer"}{r.customer_mobile ? ` · ${r.customer_mobile}` : ""}</p>
      <ul className="my-2 text-sm">{r.items.map((i, k) => <li key={k}>{i.name} × {i.quantity}</li>)}</ul>
      {r.status === "pending" ? <div className="flex gap-2"><button disabled={busy === r.id} onClick={() => confirm(`Approve only after you have ${r.payment_method === "upi" ? "seen the payment in your UPI app" : "received the cash"}. Approve?`) && act(r.id, () => supabase.rpc("approve_order", { p_order: r.id }))} className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">Approve payment</button>
        <button disabled={busy === r.id} onClick={() => { const reason = prompt("Reason (optional)") ?? null; act(r.id, () => supabase.rpc("reject_order", { p_order: r.id, p_reason: reason ?? "" })); }} className="rounded-lg border px-4 py-2 text-sm">Reject</button></div>
        : <p className={`text-sm font-medium ${r.status === "approved" ? "text-green-700" : "text-red-600"}`}>{r.status === "approved" ? "Approved – invoice created" : `Rejected${r.reject_reason ? `: ${r.reject_reason}` : ""}`}</p>}</li>);
  return (
    <div className="mx-auto max-w-2xl space-y-4"><h1 className="text-xl font-bold">Customer orders</h1>
      <p className="text-xs text-slate-500">Approving creates the invoice and deducts stock. Check your own UPI app or cash drawer first; the customer's "I have paid" is not proof.</p>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <h2 className="font-semibold">Waiting for approval ({pending.length})</h2><ul className="space-y-3">{pending.map(card)}{!pending.length && <li className="text-sm text-slate-500">No orders waiting.</li>}</ul>
      <h2 className="font-semibold">Recent</h2><ul className="space-y-3">{rows.filter((r) => r.status !== "pending").slice(0, 15).map(card)}</ul></div>);
}
