import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { Printer } from "lucide-react";
import PayQr from "../../components/PayQr";
import { supabase } from "../../lib/supabase";
import { usePageMeta } from "../../lib/useMeta";
import { inr } from "../../lib/demoData";

type Msg = { from: string; amount: number | null; text: string };
type O = { status: string; reject_reason: string | null; method: string | null; total: number; offer_total: number | null; counter_total: number | null; agreed_total: number | null; negotiation: Msg[]; items: { name: string; quantity: number }[];
  shop: { name: string; address: string; mobile: string; gstin: string | null; upi_id: string | null };
  invoice: { invoice_number: string; created_at: string; subtotal: number; discount: number; tax: number; round_off: number; total: number; items: { name: string; quantity: number; line_total: number }[] } | null };
const m = (n: number) => inr(Number(Number(n).toFixed(2)));
const inp = "w-full rounded-lg border bg-white px-3 py-2.5 text-sm";

const STRIPE = import.meta.env.VITE_STRIPE_ENABLED === "true";
export default function OrderStatus() {
  usePageMeta("Your order");
  const { token } = useParams(); const [o, setO] = useState<O | null | undefined>(undefined); const [err, setErr] = useState(""); const [offer, setOffer] = useState(""); const [note, setNote] = useState(""); const [method, setMethod] = useState<"cash" | "upi">("cash");
  const [shopCode, setShopCode] = useState<string | null>(null);
  useEffect(() => { supabase.rpc("order_shop_code", { p_token: token }).then(({ data }) => setShopCode((data as string | null) ?? null)); }, [token]);
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => { supabase.rpc("order_payment_info", { p_token: token }).then(({ data }) => setQr((data as { payment_qr_path: string | null }[] | null)?.[0]?.payment_qr_path ?? null)); }, [token]);
  const load = useCallback(async () => { const { data } = await supabase.rpc("get_order", { p_token: token }); setO(data as O | null); return data as O | null; }, [token]);
  useEffect(() => {
    let live = true, t: ReturnType<typeof setTimeout>;
    const poll = async () => { const d = await load(); if (live && (!d || !["approved", "rejected"].includes(d.status))) t = setTimeout(poll, 4000); };
    poll(); return () => { live = false; clearTimeout(t); };
  }, [load]);
  const run = async (fn: PromiseLike<{ error: { message: string } | null }>) => { setErr(""); const { error } = await fn; if (error) setErr(error.message); else load(); };
  useEffect(() => { if (shopCode && o && (o.status === "approved" || o.status === "rejected")) { try { localStorage.removeItem(`sr_order_${shopCode}`); } catch { /* ignore */ } } }, [shopCode, o?.status]);
  const cont = (primary: boolean) => shopCode ? <Link to={`/s/${shopCode}`} className={`no-print block w-full rounded-lg py-3 text-center text-sm font-medium ${primary ? "bg-brand text-white" : "border"}`}>Continue shopping</Link> : null;
  const payOnline = async () => { setErr(""); const { data, error } = await supabase.functions.invoke("create-checkout", { body: { token } }); if (error || !data?.url) return setErr("Online payment is not available right now."); window.location.href = data.url; };
  if (o === undefined) return <p className="p-6 text-sm text-slate-500">Loading…</p>;
  if (o === null) return <p className="p-6 text-sm">This order link is not valid.</p>;
  const payable = o.agreed_total ?? o.total;
  const hist = o.negotiation.length > 0 && <ul className="space-y-1 rounded-xl border bg-white p-3 text-left text-xs">{o.negotiation.map((x, k) => <li key={k}><b>{x.from === "shop" ? o.shop.name : "You"}:</b> {x.amount !== null && m(x.amount)} {x.text}</li>)}</ul>;
  const list = <ul className="rounded-xl border bg-white p-3 text-left text-sm">{o.items.map((i, k) => <li key={k} className="flex justify-between py-1"><span>{i.name}</span><span>× {i.quantity}</span></li>)}</ul>;
  const wrap = (title: string, body: React.ReactNode) => <div className="mx-auto max-w-md space-y-3 p-6 text-center"><h1 className="text-xl font-bold">{title}</h1>{body}{list}{hist}{err && <p role="alert" className="text-sm text-red-600">{err}</p>}{cont(false)}</div>;
  if (o.status === "negotiating") return wrap("Waiting for the shop", <p className="text-sm text-slate-600">You offered {m(o.offer_total ?? 0)} (list price {m(o.total)}). {o.shop.name} will reply here. Keep this page open.</p>);
  if (o.status === "countered") return wrap("The shop replied", <div className="space-y-2 text-sm">
    <p>The shop's price: <b>{m(o.counter_total ?? 0)}</b> (list price {m(o.total)}).</p>
    <button onClick={() => run(supabase.rpc("customer_respond", { p_token: token, p_action: "accept", p_amount: null, p_message: "" }))} className="w-full rounded-lg bg-brand py-2.5 font-medium text-white">Accept {m(o.counter_total ?? 0)}</button>
    <div className="flex gap-2"><input aria-label="New offer" inputMode="numeric" placeholder={`New offer (between ${o.offer_total} and ${o.counter_total})`} value={offer} onChange={(e) => setOffer(e.target.value)} className={inp} />
      <button onClick={() => run(supabase.rpc("customer_respond", { p_token: token, p_action: "offer", p_amount: Number(offer), p_message: note }))} className="rounded-lg border px-4">Send</button></div>
    <input aria-label="Message" maxLength={200} placeholder="Message (optional)" value={note} onChange={(e) => setNote(e.target.value)} className={inp} />
    <button onClick={() => run(supabase.rpc("customer_respond", { p_token: token, p_action: "decline", p_amount: null, p_message: "" }))} className="text-red-600">No thanks</button></div>);
  if (o.status === "agreed") {
    const link = o.shop.upi_id ? `upi://pay?pa=${encodeURIComponent(o.shop.upi_id)}&pn=${encodeURIComponent(o.shop.name)}&am=${Number(payable).toFixed(2)}&cu=INR&tn=${encodeURIComponent("Order payment")}` : "";
    return wrap("Price agreed", <div className="space-y-3 text-sm"><p>Final price: <b>{m(payable)}</b></p>
      <div className="grid grid-cols-2 gap-2">{(["cash", "upi"] as const).map((k) => <button key={k} disabled={k === "upi" && !(o.shop.upi_id || qr)} onClick={() => setMethod(k)} className={`rounded-lg border py-2.5 font-medium disabled:opacity-40 ${method === k ? "border-brand bg-blue-50 text-brand" : ""}`}>{k === "cash" ? "Pay cash at counter" : "Pay with UPI"}</button>)}</div>
      {method === "upi" && (link || qr) && <PayQr path={qr} link={link} amount={m(payable)} />}
      <button onClick={() => run(supabase.rpc("choose_payment", { p_token: token, p_method: method }))} className="w-full rounded-lg bg-brand py-3 font-medium text-white">{method === "upi" ? "I have paid – notify the shop" : "Send to shop"}</button>
      {STRIPE && <button onClick={payOnline} className="w-full rounded-lg border py-3 font-medium">Pay online with Stripe</button>}</div>);
  }
  if (o.status === "pending") return wrap("Waiting for the shop", <><p className="text-sm text-slate-600">{o.shop.name} has received your order of {m(payable)} and is {o.method === "upi" ? "confirming your UPI payment" : "waiting for your cash payment at the counter"}. Keep this page open.</p>{STRIPE && <button onClick={payOnline} className="w-full rounded-lg border py-3 font-medium">Pay online with Stripe instead</button>}</>);
  if (o.status === "rejected" || !o.invoice) return wrap("Order not accepted", <p className="text-sm text-slate-600">{o.reject_reason ?? "The shop could not accept this order."} Please speak to the shop.</p>);
  const v = o.invoice;
  return (
    <div className="mx-auto max-w-lg space-y-3 p-4">
      <button onClick={() => window.print()} className="no-print inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white"><Printer size={16} />Download receipt (Save as PDF)</button>
      <article className="rounded-xl border bg-white p-5 print:border-0">
        <h1 className="text-lg font-bold">{o.shop.name}</h1><p className="whitespace-pre-line text-xs text-slate-600">{o.shop.address} · {o.shop.mobile}{o.shop.gstin ? ` · GSTIN ${o.shop.gstin}` : ""}</p>
        <p className="mt-3 text-sm"><b>Receipt {v.invoice_number}</b> · {new Date(v.created_at).toLocaleString("en-IN")}</p>
        <table className="mt-2 w-full text-sm"><tbody>{v.items.map((i, k) => <tr key={k} className="border-t"><td className="py-1.5">{i.name} × {i.quantity}</td><td className="text-right">{m(i.line_total)}</td></tr>)}</tbody></table>
        <dl className="mt-3 space-y-1 text-sm">{([["Subtotal", m(v.subtotal)], ["Discount", "− " + m(v.discount)], ["GST", m(v.tax)], ["Round off", m(v.round_off)]] as const).map(([a, b]) => <div key={a} className="flex justify-between"><dt className="text-slate-500">{a}</dt><dd>{b}</dd></div>)}
          <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>Total paid</dt><dd>{m(v.total)}</dd></div></dl>
        <p className="mt-3 text-sm">Payment: {o.method === "upi" ? "UPI" : "Cash"} · confirmed by the shop</p><p className="mt-4 text-center text-sm text-slate-500">Thank you for shopping with us!</p>
      </article>
      {cont(true)}</div>);
}
