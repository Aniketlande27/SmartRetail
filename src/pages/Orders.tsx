import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { inr } from "../lib/demoData";

type Msg = { from: string; amount: number | null; text: string };
type O = { id: string; items: { name: string; quantity: number; unit_price: number; gst_rate: number; line_total: number }[]; subtotal: number; tax: number; total: number; offer_total: number | null; counter_total: number | null; agreed_total: number | null; negotiation: Msg[]; payment_method: string | null;
  customer_name: string | null; customer_mobile: string | null; status: string; reject_reason: string | null; created_at: string };
export default function Orders() {
  const { shop } = useAuth(); const [rows, setRows] = useState<O[]>([]); const [err, setErr] = useState(""); const [busy, setBusy] = useState(""); const [cn, setCn] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    if (!shop) return;
    const { data } = await supabase.from("customer_orders").select("id,items,subtotal,tax,total,offer_total,counter_total,agreed_total,negotiation,payment_method,customer_name,customer_mobile,status,reject_reason,created_at").eq("shop_id", shop.id).order("created_at", { ascending: false }).limit(50);
    if (data) setRows(data as O[]);
  }, [shop?.id]);
  useEffect(() => { load(); const t = setInterval(load, 6000); return () => clearInterval(t); }, [load]);
  const act = async (id: string, fn: () => PromiseLike<{ error: { message: string } | null }>) => { setBusy(id); setErr(""); const { error } = await fn(); setBusy(""); if (error) setErr(error.message); load(); };
  const open = rows.filter((r) => ["pending", "negotiating", "countered", "agreed"].includes(r.status));
  const pay = (r: O) => r.agreed_total ?? r.total;
  const card = (r: O) => (
    <li key={r.id} className="rounded-xl border bg-white p-4 shadow-sm">
      <div className="flex flex-wrap justify-between gap-2"><b>{r.status === "negotiating" ? `Offer ${inr(r.offer_total ?? 0)} on ${inr(r.total)}` : `${inr(pay(r))}${r.agreed_total ? ` (negotiated from ${inr(r.total)})` : ""}`}{r.payment_method ? ` · ${r.payment_method === "upi" ? "UPI (customer says paid)" : "Cash at counter"}` : ""}</b>
        <span className="text-xs text-slate-500">{new Date(r.created_at).toLocaleTimeString("en-IN")}</span></div>
      <p className="text-sm text-slate-600">{r.customer_name ?? "Customer"}{r.customer_mobile ? ` · ${r.customer_mobile}` : ""}</p>
      <Bill r={r} />
      {r.negotiation.length > 0 && <ul className="mb-2 space-y-1 rounded-lg bg-slate-50 p-2 text-xs">{r.negotiation.map((m, k) => <li key={k}><b>{m.from === "shop" ? "You" : "Customer"}:</b> {m.amount !== null && inr(m.amount)} {m.text}</li>)}</ul>}
      {r.status === "negotiating" && <div className="flex flex-wrap items-center gap-2 text-sm">
        <button disabled={busy === r.id} onClick={() => act(r.id, () => supabase.rpc("owner_respond", { p_order: r.id, p_action: "accept", p_amount: null, p_message: "" }))} className="rounded-lg bg-green-600 px-3 py-2 font-medium text-white">Accept {inr(r.offer_total ?? 0)}</button>
        <input aria-label="Counter amount" inputMode="numeric" placeholder="Counter ₹" value={cn[r.id] ?? ""} onChange={(e) => setCn({ ...cn, [r.id]: e.target.value })} className="w-28 rounded-lg border px-2 py-2" />
        <button disabled={busy === r.id} onClick={() => act(r.id, () => supabase.rpc("owner_respond", { p_order: r.id, p_action: "counter", p_amount: Number(cn[r.id]), p_message: "" }))} className="rounded-lg border px-3 py-2">Counter</button>
        <button disabled={busy === r.id} onClick={() => act(r.id, () => supabase.rpc("owner_respond", { p_order: r.id, p_action: "decline", p_amount: null, p_message: prompt("Message for the customer (optional)") ?? "" }))} className="rounded-lg border px-3 py-2 text-red-600">Decline</button></div>}
      {(r.status === "countered" || r.status === "agreed") && <p className="text-sm text-slate-600">{r.status === "countered" ? `Waiting for the customer to answer your counter of ${inr(r.counter_total ?? 0)}.` : `Price agreed at ${inr(pay(r))}. Waiting for the customer to choose payment.`}</p>}
      {r.status === "pending" && <div className="flex gap-2"><button disabled={busy === r.id} onClick={() => confirm(`Approve only after you have ${r.payment_method === "upi" ? "seen the payment in your UPI app" : "received the cash"}. Approve ${inr(pay(r))}?`) && act(r.id, () => supabase.rpc("approve_order", { p_order: r.id }))} className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">Approve payment</button>
        <button disabled={busy === r.id} onClick={() => act(r.id, () => supabase.rpc("reject_order", { p_order: r.id, p_reason: prompt("Reason (optional)") ?? "" }))} className="rounded-lg border px-4 py-2 text-sm">Reject</button></div>}
      {r.status === "approved" && <p className="text-sm font-medium text-green-700">Approved – invoice created, stock updated</p>}
      {r.status === "rejected" && <p className="text-sm font-medium text-red-600">Rejected{r.reject_reason ? `: ${r.reject_reason}` : ""}</p>}
    </li>);
  return (
    <div className="mx-auto max-w-2xl space-y-4"><h1 className="text-xl font-bold">Customer orders</h1>
      <p className="text-xs text-slate-500">Approving creates the invoice and deducts stock. Check your own UPI app or cash drawer first; the customer's "I have paid" is not proof. This page refreshes by itself.</p>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <h2 className="font-semibold">Needs attention ({open.length})</h2><ul className="space-y-3">{open.map(card)}{!open.length && <li className="text-sm text-slate-500">No open orders.</li>}</ul>
      <h2 className="font-semibold">Recent</h2><ul className="space-y-3">{rows.filter((r) => r.status === "approved" || r.status === "rejected").slice(0, 15).map(card)}</ul></div>);
}

function Bill({ r }: { r: O }) {
  const final = r.agreed_total ?? r.total; const roundOff = r.total - (r.subtotal + r.tax); const disc = r.total - final;
  const rows: [string, string][] = [["Subtotal", inr(r.subtotal)], ["GST", inr(r.tax)], ...(Math.abs(roundOff) >= 0.005 ? [["Round off", inr(Number(roundOff.toFixed(2)))] as [string, string]] : []), ...(disc > 0 ? [["Negotiated discount", "− " + inr(disc)] as [string, string]] : [])];
  return (
    <div className="my-2 overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[380px] text-xs"><thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-2">Item</th><th className="text-right">Qty</th><th className="text-right">Price</th><th className="text-right">GST</th><th className="p-2 text-right">Total</th></tr></thead>
        <tbody>{r.items.map((i, k) => <tr key={k} className="border-t"><td className="p-2">{i.name}</td><td className="text-right">{i.quantity}</td><td className="text-right">{inr(i.unit_price)}</td><td className="text-right">{i.gst_rate}%</td><td className="p-2 text-right">{inr(i.line_total)}</td></tr>)}</tbody></table>
      <dl className="space-y-0.5 border-t bg-slate-50 p-2 text-xs">{rows.map(([a, b]) => <div key={a} className="flex justify-between"><dt className="text-slate-500">{a}</dt><dd>{b}</dd></div>)}
        <div className="flex justify-between border-t pt-1 text-sm font-bold"><dt>Payable</dt><dd>{inr(final)}</dd></div></dl>
      <p className="border-t p-2 text-[11px] text-slate-500">Prices and stock are checked again when you approve.</p>
    </div>);
}
