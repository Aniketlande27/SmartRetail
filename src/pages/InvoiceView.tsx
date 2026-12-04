import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PayQr from "../components/PayQr";
import { Printer } from "lucide-react";
import { supabase } from "../lib/supabase";
import Breadcrumbs from "../components/Breadcrumbs";
import { inr } from "../lib/demoData";

type Item = { id: string; name: string; quantity: number; unit_price: number; gst_rate: number; discount_amount: number; tax_amount: number; line_total: number };
type Inv = { shop_id: string; invoice_number: string; created_at: string; customer_name: string | null; customer_mobile: string | null; subtotal: number; discount: number; tax: number; round_off: number;
  total: number; amount_paid: number; payment_method: string; payment_status: string; invoice_items: Item[] };
type ShopInfo = { name: string; address: string; mobile: string; gstin: string | null; upi_id: string | null; payment_qr_path: string | null };
const m = (n: number) => inr(Number(n.toFixed(2)));

export default function InvoiceView() {
  const { id } = useParams(); const [inv, setInv] = useState<Inv | null>(null); const [shop, setShop] = useState<ShopInfo | null>(null); const [err, setErr] = useState("");
  useEffect(() => {
    (async () => {
      const r = await supabase.from("invoices").select("*, invoice_items(*)").eq("id", id!).maybeSingle();
      if (r.error || !r.data) return setErr(r.error?.message ?? "Invoice not found.");
      setInv(r.data as unknown as Inv);
      const s = await supabase.from("shops").select("name,address,mobile,gstin,upi_id,payment_qr_path").eq("id", r.data.shop_id).maybeSingle();
      if (s.data) setShop(s.data);
    })();
  }, [id]);
  if (err) return <p role="alert" className="text-sm text-red-600">{err}</p>;
  if (!inv) return <p className="text-sm text-slate-500">Loading…</p>;
  const label = { paid: "Paid", pending: "Pending", partial: "Partially paid", failed: "Failed", cancelled: "Cancelled" }[inv.payment_status] ?? inv.payment_status;
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="no-print"><Breadcrumbs items={[["Sales History", "/sales"], ["Invoice"]]} /></div>
      <div className="no-print flex flex-wrap gap-2">
        <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white"><Printer size={16} />Print / Save as PDF</button>
        <Link to="/billing" className="rounded-lg border bg-white px-4 py-2.5 text-sm font-medium">New bill</Link>
        {inv.customer_mobile && <a target="_blank" rel="noopener noreferrer" className="rounded-lg border bg-white px-4 py-2.5 text-sm font-medium" href={`https://wa.me/91${inv.customer_mobile}?text=${encodeURIComponent(`Hello${inv.customer_name ? " " + inv.customer_name : ""}, thank you for shopping at ${shop?.name ?? "our shop"}. Invoice ${inv.invoice_number}: ${m(inv.total)} (${label}).`)}`}>Share on WhatsApp</a>}
      </div>
      <article className="rounded-xl border bg-white p-6 shadow-sm print:border-0 print:shadow-none">
        <header className="flex flex-wrap justify-between gap-3 border-b pb-4">
          <div><h1 className="text-xl font-bold">{shop?.name}</h1><p className="whitespace-pre-line text-sm text-slate-600">{shop?.address}</p>
            <p className="text-sm text-slate-600">Mobile: {shop?.mobile}{shop?.gstin ? ` · GSTIN: ${shop.gstin}` : ""}</p></div>
          <div className="text-right text-sm"><div className="text-lg font-bold">Invoice {inv.invoice_number}</div><div>{new Date(inv.created_at).toLocaleString("en-IN")}</div></div>
        </header>
        <p className="mt-3 text-sm"><b>Customer:</b> {inv.customer_name ?? "Walk-in customer"}{inv.customer_mobile ? ` · ${inv.customer_mobile}` : ""}</p>
        <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-sm">
          <thead className="text-left text-xs text-slate-500"><tr><th className="py-2">Item</th><th className="text-right">Qty</th><th className="text-right">Price</th><th className="text-right">Disc.</th><th className="text-right">GST</th><th className="text-right">Total</th></tr></thead>
          <tbody>{inv.invoice_items.map((i) => (
            <tr key={i.id} className="border-t"><td className="py-2">{i.name}</td><td className="text-right">{i.quantity}</td><td className="text-right">{m(i.unit_price)}</td>
              <td className="text-right">{m(i.discount_amount)}</td><td className="text-right">{m(i.tax_amount)} <span className="text-xs text-slate-500">({i.gst_rate}%)</span></td><td className="text-right">{m(i.line_total)}</td></tr>))}</tbody></table></div>
        <dl className="ml-auto mt-4 w-full max-w-xs space-y-1 text-sm">
          {([["Subtotal", m(inv.subtotal)], ["Discount", "− " + m(inv.discount)], ["GST", m(inv.tax)], ["Round off", m(inv.round_off)]] as const).map(([a, b]) => <div key={a} className="flex justify-between"><dt className="text-slate-500">{a}</dt><dd>{b}</dd></div>)}
          <div className="flex justify-between border-t pt-2 text-lg font-bold"><dt>Grand total</dt><dd>{m(inv.total)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Paid</dt><dd>{m(inv.amount_paid)}</dd></div>
          {inv.total > inv.amount_paid && <div className="flex justify-between"><dt className="text-slate-500">Balance</dt><dd>{m(inv.total - inv.amount_paid)}</dd></div>}
        </dl>
        <p className="mt-4 text-sm"><b>Payment:</b> {inv.payment_method} · {label}</p>
        {inv.payment_method === "UPI" && inv.total > inv.amount_paid && (shop?.upi_id || shop?.payment_qr_path) && <div className="mt-3"><PayQr path={shop?.payment_qr_path ?? null} link={shop?.upi_id ? `upi://pay?pa=${encodeURIComponent(shop.upi_id)}&pn=${encodeURIComponent(shop.name)}&am=${(inv.total - inv.amount_paid).toFixed(2)}&cu=INR&tn=${encodeURIComponent(inv.invoice_number)}` : ""} amount={m(inv.total - inv.amount_paid)} /></div>}
        <p className="mt-6 text-center text-sm text-slate-500">Thank you for shopping with us!</p>
      </article>
    </div>);
}
