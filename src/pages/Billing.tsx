import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import { QRCodeSVG } from "qrcode.react";
import PayQr from "../components/PayQr";
import { Camera, Minus, Pause, Play, Plus, Search, Square, Trash2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { Line, lineCalc, rs, totals } from "../lib/billing";

type Found = { id: string; name: string; barcode: string | null; unit: string; selling_price: number; gst_rate: number; inventory: { quantity: number } | { quantity: number }[] | null };
const SEL = "id,name,barcode,unit,selling_price,gst_rate,inventory(quantity)";
const stockOf = (r: Found) => Number((Array.isArray(r.inventory) ? r.inventory[0]?.quantity : r.inventory?.quantity) ?? 0);
const FORMATS = [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39];
const cell = "w-full rounded border px-2 py-1.5 text-sm disabled:bg-slate-100";

export default function Billing() {
  const { shop } = useAuth(); const nav = useNavigate();
  const canEdit = shop?.role === "owner" || shop?.role === "manager";
  const [lines, setLines] = useState<Line[]>([]); const linesRef = useRef<Line[]>([]);
  const commit = (n: Line[]) => { linesRef.current = n; setLines(n); };
  const [scan, setScan] = useState<"idle" | "scanning" | "paused">("idle");
  const [note, setNote] = useState<{ t: string; ok: boolean } | null>(null);
  const [unknown, setUnknown] = useState<string | null>(null); const [custom, setCustom] = useState({ name: "", price: "", gst: "0" });
  const [manual, setManual] = useState(""); const [q, setQ] = useState(""); const [results, setResults] = useState<Found[]>([]);
  const [cust, setCust] = useState({ name: "", mobile: "" }); const [method, setMethod] = useState("Cash"); const [pay, setPay] = useState("paid"); const [paidAmt, setPaidAmt] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const key = useRef(crypto.randomUUID());
  const videoRef = useRef<HTMLVideoElement>(null); const controls = useRef<{ stop: () => void } | null>(null);
  const paused = useRef(false); const last = useRef({ code: "", t: 0 }); const inflight = useRef(new Set<string>());
  const say = (t: string, ok = false) => setNote({ t, ok });
  const [upi, setUpi] = useState<string | null>(null); const [qrp, setQrp] = useState<string | null>(null);
  useEffect(() => { if (shop) supabase.from("shops").select("upi_id,payment_qr_path").eq("id", shop.id).maybeSingle().then(({ data }) => { setUpi(data?.upi_id ?? null); setQrp(data?.payment_qr_path ?? null); }); }, [shop?.id]);

  const add = (r: Found) => {
    const cur = linesRef.current, i = cur.findIndex((l) => l.product_id === r.id), stock = stockOf(r);
    if (stock <= 0) return say(`${r.name} is out of stock`);
    if (i >= 0) {
      if (cur[i].qty + 1 > stock) return say(`Only ${stock} ${r.unit} of ${r.name} in stock`);
      commit(cur.map((l, j) => (j === i ? { ...l, qty: l.qty + 1, stock } : l)));
    } else commit([...cur, { key: crypto.randomUUID(), product_id: r.id, name: r.name, barcode: r.barcode, unit: r.unit, qty: 1, price: r.selling_price, gst: r.gst_rate, disc: 0, stock }]);
    say(`Added ${r.name}`, true);
  };
  const lookup = async (raw: string) => {
    const code = raw.trim(); if (!code || !shop || inflight.current.has(code)) return; inflight.current.add(code);
    try {
      const { data, error } = await supabase.from("products").select(SEL).eq("shop_id", shop.id).eq("barcode", code).eq("status", "active").maybeSingle();
      if (error) return say(error.message);
      if (!data) { setUnknown(code); return say(`Barcode ${code} not found`); }
      setUnknown(null); add(data as unknown as Found);
    } finally { inflight.current.delete(code); }
  };
  const onDecode = (code: string) => {
    if (paused.current) return; const now = Date.now();
    if (last.current.code === code && now - last.current.t < 2000) { last.current.t = now; return; } // same barcode still in view
    last.current = { code, t: now }; lookup(code);
  };
  const decodeRef = useRef(onDecode); decodeRef.current = onDecode;

  const start = async () => {
    try {
      const reader = new BrowserMultiFormatReader(new Map<DecodeHintType, unknown>([[DecodeHintType.POSSIBLE_FORMATS, FORMATS]]));
      controls.current = await reader.decodeFromConstraints({ video: { facingMode: "environment" } }, videoRef.current!, (res) => { if (res) decodeRef.current(res.getText()); });
      paused.current = false; setScan("scanning");
    } catch (e) {
      const n = (e as { name?: string })?.name;
      say(n === "NotAllowedError" ? "Camera permission denied. Allow camera access in the browser and try again." : n === "NotFoundError" ? "No camera found. Use manual entry." : "Could not start the camera (it needs HTTPS or localhost).");
      setScan("idle");
    }
  };
  const pause = () => { paused.current = true; videoRef.current?.pause(); setScan("paused"); };
  const resume = () => { paused.current = false; videoRef.current?.play(); setScan("scanning"); };
  const stop = () => { controls.current?.stop(); controls.current = null; setScan("idle"); };
  useEffect(() => () => controls.current?.stop(), []);

  useEffect(() => {
    if (q.trim().length < 2 || !shop) return setResults([]);
    const t = setTimeout(async () => {
      const { data } = await supabase.from("products").select(SEL).eq("shop_id", shop.id).eq("status", "active").ilike("name", `%${q.trim().replace(/[%,]/g, "")}%`).limit(6);
      setResults((data ?? []) as unknown as Found[]);
    }, 250);
    return () => clearTimeout(t);
  }, [q, shop?.id]);

  const upd = (k: string, p: Partial<Line>) => commit(linesRef.current.map((l) => (l.key === k ? { ...l, ...p } : l)));
  const num = (v: string) => (v === "" ? 0 : Number(v));
  const step = (l: Line, d: number) => { const n = Math.max(0, l.qty + d); if (l.stock !== null && n > l.stock) return say(`Only ${l.stock} ${l.unit} in stock`); upd(l.key, { qty: n }); };
  const remove = (l: Line) => confirm(`Remove ${l.name}?`) && commit(linesRef.current.filter((x) => x.key !== l.key));
  const addCustom = () => {
    const price = Number(custom.price), gst = Number(custom.gst);
    if (custom.name.trim().length < 2 || !(price >= 0) || custom.price === "" || !(gst >= 0 && gst <= 100)) return say("Enter a name, a valid price and GST (0-100).");
    commit([...linesRef.current, { key: crypto.randomUUID(), product_id: null, name: custom.name.trim(), barcode: unknown, unit: "piece", qty: 1, price, gst, disc: 0, stock: null }]);
    setCustom({ name: "", price: "", gst: "0" }); setUnknown(null); say("Custom item added", true);
  };

  const t = totals(lines);
  const confirmBill = async () => {
    setErr("");
    if (!shop) return; if (!lines.length) return setErr("Scan or add at least one product.");
    for (const l of lines) {
      if (!(l.qty > 0)) return setErr(`Enter a quantity for ${l.name}.`);
      if (l.stock !== null && l.qty > l.stock) return setErr(`Only ${l.stock} ${l.unit} of ${l.name} in stock.`);
      if (!(l.price >= 0) || !(l.gst >= 0 && l.gst <= 100) || !(l.disc >= 0 && l.disc <= 100)) return setErr(`Check price, GST and discount for ${l.name}.`);
    }
    if (cust.mobile && !/^[6-9]\d{9}$/.test(cust.mobile)) return setErr("Enter a valid 10-digit mobile number or leave it empty.");
    if (t.total <= 0) return setErr("Bill total must be more than zero.");
    const paid = Number(paidAmt); if (pay === "partial" && !(paid > 0 && paid * 100 < t.total)) return setErr("Partial amount must be above 0 and below the total.");
    setBusy(true);
    const items = lines.map((l) => (l.product_id ? { product_id: l.product_id, quantity: l.qty, discount_pct: l.disc, unit_price: l.price, gst_rate: l.gst }
      : { name: l.name, quantity: l.qty, discount_pct: l.disc, unit_price: l.price, gst_rate: l.gst }));
    const { data, error } = await supabase.rpc("create_invoice", { p_shop: shop.id, p_key: key.current, p_customer_name: cust.name, p_customer_mobile: cust.mobile, p_method: method, p_status: pay, p_paid: pay === "partial" ? paid : 0, p_items: items });
    setBusy(false); if (error) return setErr(error.message);
    key.current = crypto.randomUUID(); nav(`/invoice/${data}`);
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">New Bill</h1>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
          <h2 className="font-semibold">Scan products</h2>
          <video ref={videoRef} muted playsInline className={`w-full rounded-lg bg-slate-900 ${scan === "idle" ? "hidden" : ""}`} aria-label="Camera preview" />
          <div className="flex flex-wrap gap-2 text-sm">
            {scan === "idle" && <button onClick={start} className="inline-flex items-center gap-2 rounded-lg bg-brand px-3 py-2 text-white"><Camera size={16} />Start scanning</button>}
            {scan === "scanning" && <button onClick={pause} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2"><Pause size={16} />Pause</button>}
            {scan === "paused" && <button onClick={resume} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2"><Play size={16} />Resume</button>}
            {scan !== "idle" && <button onClick={stop} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2"><Square size={16} />Stop</button>}
          </div>
          {note && <p role="status" className={`text-sm ${note.ok ? "text-green-700" : "text-red-600"}`}>{note.t}</p>}
          <form onSubmit={(e) => { e.preventDefault(); lookup(manual); setManual(""); }} className="flex gap-2">
            <input aria-label="Barcode" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Type barcode" inputMode="numeric" className={cell} /><button className="rounded-lg border px-3 text-sm">Add</button></form>
          <div className="relative"><Search size={16} className="absolute left-3 top-2.5 text-slate-400" aria-hidden />
            <input aria-label="Search product" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" className="w-full rounded border py-2 pl-9 pr-2 text-sm" /></div>
          {results.map((r) => <button key={r.id} onClick={() => { add(r); setQ(""); }} className="flex w-full justify-between rounded border px-3 py-2 text-left text-sm hover:bg-slate-50"><span>{r.name}</span><span className="text-slate-500">{stockOf(r)} {r.unit}</span></button>)}
          {unknown && (
            <div className="space-y-2 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm">
              <p>Barcode <b>{unknown}</b> is not in your products.</p>
              {canEdit ? <>
                <input aria-label="Item name" placeholder="Item name" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} className={cell} />
                <div className="flex gap-2"><input aria-label="Price" placeholder="Price ₹" inputMode="decimal" value={custom.price} onChange={(e) => setCustom({ ...custom, price: e.target.value })} className={cell} />
                  <input aria-label="GST %" placeholder="GST %" inputMode="decimal" value={custom.gst} onChange={(e) => setCustom({ ...custom, gst: e.target.value })} className={cell} /></div>
                <button onClick={addCustom} className="rounded-lg bg-brand px-3 py-2 text-white">Add as one-time item</button>
                <p className="text-xs text-slate-600">One-time items don't change stock. To track stock, add the product on the Products page.</p></>
                : <p>Ask the owner or manager to add this product.</p>}
            </div>)}
        </section>
        <section className="rounded-xl border bg-white p-4 shadow-sm lg:col-span-2">
          <h2 className="mb-3 font-semibold">Bill items</h2>
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-slate-500"><tr><th>Product</th><th>Qty</th><th>Price ₹</th><th>GST %</th><th>Disc %</th><th className="text-right">Total</th><th /></tr></thead>
            <tbody>{lines.map((l) => (
              <tr key={l.key} className="border-t align-top">
                <td className="py-2 pr-2"><input aria-label="Product name" value={l.name} disabled={l.product_id !== null} onChange={(e) => upd(l.key, { name: e.target.value })} className={cell} /><div className="text-xs text-slate-500">{l.barcode}</div></td>
                <td className="pr-2"><div className="flex items-center gap-1"><button aria-label="Decrease" onClick={() => step(l, -1)} className="rounded border p-1.5"><Minus size={14} /></button>
                  <input aria-label="Quantity" inputMode="decimal" value={l.qty} onChange={(e) => upd(l.key, { qty: num(e.target.value) })} className={`${cell} w-16 text-center`} />
                  <button aria-label="Increase" onClick={() => step(l, 1)} className="rounded border p-1.5"><Plus size={14} /></button></div></td>
                <td className="pr-2"><input aria-label="Unit price" inputMode="decimal" disabled={!canEdit} value={l.price} onChange={(e) => upd(l.key, { price: num(e.target.value) })} className={`${cell} w-20`} /></td>
                <td className="pr-2"><input aria-label="GST percent" inputMode="decimal" disabled={!canEdit} value={l.gst} onChange={(e) => upd(l.key, { gst: num(e.target.value) })} className={`${cell} w-16`} /></td>
                <td className="pr-2"><input aria-label="Discount percent" inputMode="decimal" value={l.disc} onChange={(e) => upd(l.key, { disc: num(e.target.value) })} className={`${cell} w-16`} /></td>
                <td className="py-2 text-right font-medium">{rs(lineCalc(l).total)}</td>
                <td><button aria-label={`Remove ${l.name}`} onClick={() => remove(l)} className="p-2 text-red-600"><Trash2 size={16} /></button></td></tr>))}
              {!lines.length && <tr><td colSpan={7} className="p-8 text-center text-slate-500">Scan a barcode or search a product to start the bill.</td></tr>}</tbody></table></div>
          {!canEdit && <p className="mt-2 text-xs text-slate-500">Prices and GST can be changed by owners and managers only.</p>}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="space-y-2 text-sm">
              <input aria-label="Customer name" placeholder="Customer name (optional)" value={cust.name} onChange={(e) => setCust({ ...cust, name: e.target.value })} className={cell} />
              <input aria-label="Customer mobile" placeholder="Mobile (optional)" inputMode="numeric" maxLength={10} value={cust.mobile} onChange={(e) => setCust({ ...cust, mobile: e.target.value })} className={cell} />
              <select aria-label="Payment method" value={method} onChange={(e) => { setMethod(e.target.value); if (e.target.value === "UPI") setPay("pending"); }} className={cell}>{["Cash", "UPI", "Card", "Other"].map((m) => <option key={m}>{m}</option>)}</select>
              <select aria-label="Payment status" value={pay} onChange={(e) => setPay(e.target.value)} className={cell}>
                <option value="paid" disabled={method === "UPI"}>Paid</option><option value="pending">Pending</option><option value="partial" disabled={method === "UPI"}>Partially paid</option></select>
              {pay === "partial" && <input aria-label="Amount paid" placeholder="Amount paid ₹" inputMode="decimal" value={paidAmt} onChange={(e) => setPaidAmt(e.target.value)} className={cell} />}
              {method === "UPI" && (upi || qrp ? <PayQr path={qrp} link={upi ? `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(shop?.name ?? "Shop")}&am=${(t.total / 100).toFixed(2)}&cu=INR` : ""} amount={rs(t.total)} /> : <p className="text-xs text-orange-700">No payment QR or UPI ID is set. The owner can add it in Settings.</p>)}
              {method === "UPI" && <p className="text-xs text-slate-500">UPI bills are saved as Pending. After checking the payment in the UPI app, record it on the Payments page.</p>}
            </div>
            <dl className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
              {[["Unique products", String(t.items)], ["Total quantity", String(t.qty)], ["Subtotal", rs(t.gross)], ["Discount", "− " + rs(t.disc)], ["GST", rs(t.tax)], ["Round off", rs(t.roundOff)]].map(([a, b]) => <div key={a} className="flex justify-between"><dt className="text-slate-500">{a}</dt><dd>{b}</dd></div>)}
              <div className="flex justify-between border-t pt-2 text-lg font-bold"><dt>Payable</dt><dd>{rs(t.total)}</dd></div>
            </dl>
          </div>
          {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
          <button onClick={confirmBill} disabled={busy} className="mt-3 w-full rounded-lg bg-brand py-3 text-sm font-medium text-white disabled:opacity-60">{busy ? "Saving…" : "Confirm & generate invoice"}</button>
        </section>
      </div>
    </div>);
}
