import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { Minus, Plus, Search, Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabase";
import PayQr from "../../components/PayQr";
import { rs } from "../../lib/billing";
import { usePageMeta } from "../../lib/useMeta";

type R = { id: string; name: string; unit: string; price: number; gst_rate: number; available: boolean };
type C = R & { qty: number };
const inp = "w-full rounded-lg border bg-white px-3 py-2.5 text-sm";

export default function Storefront() {
  usePageMeta("Order from this shop");
  const { code } = useParams(); const nav = useNavigate();
  const [lastOrder] = useState(() => { try { return localStorage.getItem(`sr_order_${code}`); } catch { return null; } });
  const [shop, setShop] = useState<{ name: string; upi_id: string | null; address?: string; mobile?: string; payment_qr_path?: string | null } | null | undefined>(undefined);
  const [q, setQ] = useState(""); const [res, setRes] = useState<R[]>([]); const [cart, setCart] = useState<C[]>([]);
  const [method, setMethod] = useState<"cash" | "upi">("cash"); const [who, setWho] = useState({ name: "", mobile: "" }); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { supabase.rpc("public_shop_info", { p_code: code }).then(({ data }) => setShop(data?.[0] ?? null)); }, [code]);
  useEffect(() => {
    if (!q.trim()) return setRes([]);
    const t = setTimeout(async () => { const { data } = await supabase.rpc("public_search_products", { p_code: code, p_q: q }); setRes((data ?? []) as R[]); }, 250);
    return () => clearTimeout(t);
  }, [q, code]);
  const add = (r: R, q = 1) => setCart((c) => c.some((x) => x.id === r.id) ? c.map((x) => x.id === r.id ? { ...x, qty: Math.min(50, +(x.qty + q).toFixed(3)) } : x) : [...c, { ...r, qty: Math.min(50, q) }]);
  const setQty = (id: string, n: number) => setCart((c) => c.map((x) => (x.id === id ? { ...x, qty: n } : x)));
  const step = (id: string, d: number) => setCart((c) => c.map((x) => x.id === id ? { ...x, qty: Math.max(1, Math.min(50, x.qty + d)) } : x));
  let raw = 0; cart.forEach((l) => { const g = Math.round(l.qty * Math.round(l.price * 100)); raw += g + Math.round((g * l.gst_rate) / 100); });
  const total = Math.round(raw / 100) * 100;
  const upiLink = shop?.upi_id ? `upi://pay?pa=${encodeURIComponent(shop.upi_id)}&pn=${encodeURIComponent(shop.name)}&am=${(total / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent("Order payment")}` : "";
  const [neg, setNeg] = useState({ offer: "", msg: "" });
  const negotiate = async () => {
    setErr(""); const offer = Number(neg.offer); if (!cart.length) return setErr("Add at least one item."); if (!Number.isInteger(offer) || offer <= 0 || offer * 100 >= total) return setErr(`Enter a whole-rupee offer below ${rs(total)}.`);
    if (who.mobile && !/^[6-9]\d{9}$/.test(who.mobile)) return setErr("Enter a valid 10-digit mobile number or leave it empty.");
    setBusy(true); const { data, error } = await supabase.rpc("place_negotiation", { p_code: code, p_items: cart.map((c) => ({ product_id: c.id, quantity: c.qty })), p_offer: offer, p_message: neg.msg, p_name: who.name, p_mobile: who.mobile }); setBusy(false);
    if (error) return setErr(error.message); { const tk = (data as { token: string }).token; try { localStorage.setItem(`sr_order_${code}`, tk); } catch { /* ignore */ } nav(`/o/${tk}`); }
  };
  const send = async () => {
    setErr(""); if (!cart.length) return setErr("Add at least one item.");
    if (who.mobile && !/^[6-9]\d{9}$/.test(who.mobile)) return setErr("Enter a valid 10-digit mobile number or leave it empty.");
    setBusy(true);
    const { data, error } = await supabase.rpc("place_order", { p_code: code, p_items: cart.map((c) => ({ product_id: c.id, quantity: c.qty })), p_method: method, p_name: who.name, p_mobile: who.mobile });
    setBusy(false); if (error) return setErr(error.message); { const tk = (data as { token: string }).token; try { localStorage.setItem(`sr_order_${code}`, tk); } catch { /* ignore */ } nav(`/o/${tk}`); }
  };
  if (shop === undefined) return <p className="p-6 text-sm text-slate-500">Loading…</p>;
  if (shop === null) return <p className="p-6 text-sm">This shop link is not valid.</p>;
  return (
    <div className="mx-auto max-w-lg space-y-4 p-4">
      <h1 className="text-xl font-bold">{shop.name}</h1>{shop.address && <p className="text-xs text-slate-500">{shop.address}{shop.mobile ? ` · ${shop.mobile}` : ""}</p>}<p className="text-sm text-slate-500">Search items, add them to your cart and send your order to the shop. No login needed.</p>
      {lastOrder && <Link to={`/o/${lastOrder}`} className="block rounded-lg border p-3 text-sm">You have an order in progress. <span className="font-medium text-brand">View order status</span></Link>}
      <div className="relative"><Search size={16} className="absolute left-3 top-3.5 text-slate-400" aria-hidden /><input aria-label="Search items" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for an item" className={`${inp} pl-9`} /></div>
      <ul className="space-y-2">{res.map((r) => <ResultRow key={r.id} r={r} onAdd={add} />)}
        {q.trim() && !res.length && <li className="text-sm text-slate-500">No items found.</li>}</ul>
      <section className="space-y-3 rounded-xl border bg-white p-4"><h2 className="font-semibold">Your cart</h2>
        {cart.map((l) => (<div key={l.id} className="flex items-center justify-between text-sm"><span className="flex-1">{l.name}</span>
          <button aria-label="Decrease" onClick={() => step(l.id, -1)} className="rounded border p-1"><Minus size={14} /></button><QtyInput value={l.qty} onCommit={(n) => setQty(l.id, n)} label={`Quantity of ${l.name}`} /><button aria-label="Increase" onClick={() => step(l.id, 1)} className="rounded border p-1"><Plus size={14} /></button>
          <button aria-label={`Remove ${l.name}`} onClick={() => setCart(cart.filter((x) => x.id !== l.id))} className="ml-2 p-1 text-red-600"><Trash2 size={16} /></button></div>))}
        {!cart.length && <p className="text-sm text-slate-500">Your cart is empty.</p>}
        {!!cart.length && <>
          <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>Total (incl. GST)</span><span>{rs(total)}</span></div>
          <input aria-label="Your name" placeholder="Your name (optional)" value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} className={inp} />
          <input aria-label="Mobile" placeholder="Mobile (optional)" inputMode="numeric" maxLength={10} value={who.mobile} onChange={(e) => setWho({ ...who, mobile: e.target.value })} className={inp} />
          <div className="grid grid-cols-2 gap-2 text-sm">{(["cash", "upi"] as const).map((m) => <button key={m} disabled={m === "upi" && !(shop.upi_id || shop.payment_qr_path)} onClick={() => setMethod(m)} className={`rounded-lg border py-2.5 font-medium disabled:opacity-40 ${method === m ? "border-brand bg-blue-50 text-brand" : ""}`}>{m === "cash" ? "Pay cash at counter" : "Pay with UPI"}</button>)}</div>
          {method === "upi" && (upiLink || shop.payment_qr_path) && <PayQr path={shop.payment_qr_path ?? null} link={upiLink} amount={rs(total)} />}
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
          <details className="rounded-lg border p-3 text-sm"><summary className="cursor-pointer font-medium">Ask for a better price</summary><div className="mt-2 space-y-2"><input aria-label="Your offer" inputMode="numeric" placeholder="Your offer in ₹ (whole rupees)" value={neg.offer} onChange={(e) => setNeg({ ...neg, offer: e.target.value })} className={inp} />
            <input aria-label="Message to the shop" maxLength={200} placeholder="Message (optional)" value={neg.msg} onChange={(e) => setNeg({ ...neg, msg: e.target.value })} className={inp} />
            <button onClick={negotiate} disabled={busy} className="w-full rounded-lg border py-2.5 font-medium disabled:opacity-60">Send my offer to the shop</button><p className="text-xs text-slate-500">You pay only after the shop agrees on a price.</p></div></details>
          <button onClick={send} disabled={busy} className="w-full rounded-lg bg-brand py-3 text-sm font-medium text-white disabled:opacity-60">{busy ? "Sending…" : method === "upi" ? "I have paid – notify the shop" : "Send order to shop"}</button></>}
        {!cart.length && err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      </section>
      <p className="pt-2 text-center text-xs text-slate-400">Powered by Smart Retail</p>
    </div>);
}

function QtyInput({ value, onCommit, label }: { value: number; onCommit: (n: number) => void; label: string }) {
  const [t, setT] = useState(String(value));
  useEffect(() => setT(String(value)), [value]);
  return <input aria-label={label} inputMode="decimal" value={t} onChange={(e) => { const v = e.target.value; if (!/^\d{0,2}(\.\d{0,3})?$/.test(v)) return; setT(v); const n = Number(v); if (n > 0 && n <= 50) onCommit(n); }} onBlur={() => setT(String(value))} className="w-16 rounded border px-2 py-1 text-center text-sm" />;
}

function ResultRow({ r, onAdd }: { r: R; onAdd: (r: R, q: number) => void }) {
  const [q, setQ] = useState(1);
  return (
    <li className="flex items-center justify-between rounded-xl border bg-white p-3"><div><div className="font-medium">{r.name}</div><div className="text-xs text-slate-500">{rs(Math.round(r.price * 100))} / {r.unit}</div></div>
      <div className="flex items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-xs ${r.available ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>{r.available ? "Available" : "Not available"}</span>
        {r.available && <QtyInput value={q} onCommit={setQ} label={`Quantity of ${r.name}`} />}
        <button disabled={!r.available} onClick={() => onAdd(r, q)} aria-label={`Add ${r.name}`} className="rounded-lg bg-brand p-2 text-white disabled:opacity-40"><Plus size={16} /></button></div></li>);
}
