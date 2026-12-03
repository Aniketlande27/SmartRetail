import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Printer } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { usePageMeta } from "../../lib/useMeta";
import { inr } from "../../lib/demoData";

type O = { status: string; reject_reason: string | null; method: string; total: number; items: { name: string; quantity: number }[];
  shop: { name: string; address: string; mobile: string; gstin: string | null };
  invoice: { invoice_number: string; created_at: string; subtotal: number; discount: number; tax: number; round_off: number; total: number;
    items: { name: string; quantity: number; unit_price: number; gst_rate: number; tax_amount: number; line_total: number }[] } | null };
const m = (n: number) => inr(Number(Number(n).toFixed(2)));

export default function OrderStatus() {
  usePageMeta("Your order");
  const { token } = useParams(); const [o, setO] = useState<O | null | undefined>(undefined);
  useEffect(() => {
    let live = true, t: ReturnType<typeof setTimeout>;
    const poll = async () => { const { data } = await supabase.rpc("get_order", { p_token: token }); if (!live) return; setO(data as O | null); if (!data || (data as O).status === "pending") t = setTimeout(poll, 4000); };
    poll(); return () => { live = false; clearTimeout(t); };
  }, [token]);
  if (o === undefined) return <p className="p-6 text-sm text-slate-500">Loading…</p>;
  if (o === null) return <p className="p-6 text-sm">This order link is not valid.</p>;
  if (o.status === "pending") return (
    <div className="mx-auto max-w-md space-y-3 p-6 text-center"><h1 className="text-xl font-bold">Waiting for the shop</h1>
      <p className="text-sm text-slate-600">{o.shop.name} has received your order of {m(o.total)} and is {o.method === "upi" ? "confirming your UPI payment" : "waiting for your cash payment at the counter"}. Keep this page open.</p>
      <ul className="rounded-xl border bg-white p-3 text-left text-sm">{o.items.map((i, k) => <li key={k} className="flex justify-between py-1"><span>{i.name}</span><span>× {i.quantity}</span></li>)}</ul></div>);
  if (o.status === "rejected" || !o.invoice) return (
    <div className="mx-auto max-w-md space-y-2 p-6 text-center"><h1 className="text-xl font-bold">Order not accepted</h1><p className="text-sm text-slate-600">{o.reject_reason ?? "The shop could not accept this order."} Please speak to the shop.</p></div>);
  const v = o.invoice;
  return (
    <div className="mx-auto max-w-lg space-y-3 p-4">
      <button onClick={() => window.print()} className="no-print inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white"><Printer size={16} />Download receipt (Save as PDF)</button>
      <article className="rounded-xl border bg-white p-5 print:border-0">
        <h1 className="text-lg font-bold">{o.shop.name}</h1><p className="whitespace-pre-line text-xs text-slate-600">{o.shop.address} · {o.shop.mobile}{o.shop.gstin ? ` · GSTIN ${o.shop.gstin}` : ""}</p>
        <p className="mt-3 text-sm"><b>Receipt {v.invoice_number}</b> · {new Date(v.created_at).toLocaleString("en-IN")}</p>
        <table className="mt-2 w-full text-sm"><tbody>{v.items.map((i, k) => <tr key={k} className="border-t"><td className="py-1.5">{i.name} × {i.quantity}</td><td className="text-right">{m(i.line_total)}</td></tr>)}</tbody></table>
        <dl className="mt-3 space-y-1 text-sm">{([["Subtotal", m(v.subtotal)], ["GST", m(v.tax)], ["Round off", m(v.round_off)]] as const).map(([a, b]) => <div key={a} className="flex justify-between"><dt className="text-slate-500">{a}</dt><dd>{b}</dd></div>)}
          <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>Total paid</dt><dd>{m(v.total)}</dd></div></dl>
        <p className="mt-3 text-sm">Payment: {o.method === "upi" ? "UPI" : "Cash"} · confirmed by the shop</p><p className="mt-4 text-center text-sm text-slate-500">Thank you for shopping with us!</p>
      </article></div>);
}
