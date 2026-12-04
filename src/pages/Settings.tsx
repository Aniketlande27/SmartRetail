import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import PaymentQr from "../components/PaymentQr";
import ThemePicker from "../components/ThemePicker";
import Team from "../components/Team";
import { inputCls } from "./auth/AuthShell";

export default function Settings() {
  const { shop, session, refreshShop, signOut } = useAuth(); const owner = shop?.role === "owner";
  const [s, setS] = useState({ name: "", address: "", mobile: "", email: "", gstin: "", upi: "", prefix: "INV", low: "10", inapp: true, wa: false });
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [pw, setPw] = useState("");
  useEffect(() => {
    if (!shop) return;
    (async () => {
      const [a, b] = await Promise.all([supabase.from("shops").select("name,address,mobile,email,gstin,upi_id").eq("id", shop.id).maybeSingle(), supabase.from("shop_settings").select("*").eq("shop_id", shop.id).maybeSingle()]);
      if (a.data && b.data) setS({ name: a.data.name, address: a.data.address, mobile: a.data.mobile, email: a.data.email ?? "", gstin: a.data.gstin ?? "", upi: a.data.upi_id ?? "", prefix: b.data.invoice_prefix, low: String(b.data.low_stock_default), inapp: b.data.notify_inapp, wa: b.data.notify_whatsapp });
    })();
  }, [shop?.id]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(""); setErr(""); if (!shop) return;
    if (s.name.trim().length < 2 || s.address.trim().length < 5) return setErr("Enter the shop name and address.");
    if (!/^[6-9]\d{9}$/.test(s.mobile)) return setErr("Enter a valid 10-digit mobile number.");
    if (s.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s.gstin.toUpperCase())) return setErr("Enter a valid GSTIN or leave it empty.");
    if (s.upi && !/^[A-Za-z0-9._-]{2,}@[A-Za-z]{2,}$/.test(s.upi.trim())) return setErr("Enter a valid UPI ID, e.g. shop@upi.");
    if (!/^[A-Z0-9]{2,6}$/.test(s.prefix)) return setErr("Invoice prefix: 2-6 capital letters or digits.");
    if (!/^\d{1,6}$/.test(s.low)) return setErr("Enter a valid low-stock threshold.");
    const a = await supabase.from("shops").update({ name: s.name.trim(), address: s.address.trim(), mobile: s.mobile, email: s.email || null, gstin: s.gstin ? s.gstin.toUpperCase() : null, upi_id: s.upi ? s.upi.trim() : null }).eq("id", shop.id);
    const b = await supabase.from("shop_settings").update({ invoice_prefix: s.prefix, low_stock_default: Number(s.low), notify_inapp: s.inapp, notify_whatsapp: s.wa }).eq("shop_id", shop.id);
    if (a.error || b.error) return setErr((a.error ?? b.error)!.message); await refreshShop(); setMsg("Settings saved.");
  };
  const changePw = async () => { setMsg(""); setErr(""); if (pw.length < 8) return setErr("Use at least 8 characters."); const { error } = await supabase.auth.updateUser({ password: pw }); if (error) setErr(error.message); else { setPw(""); setMsg("Password updated."); } };
  const f = (k: "name" | "address" | "mobile" | "email" | "gstin" | "upi" | "prefix" | "low", label: string) => <label className="block text-sm font-medium">{label}<input disabled={!owner} value={s[k]} onChange={(e) => setS({ ...s, [k]: e.target.value })} className={`${inputCls} disabled:bg-slate-100`} /></label>;
  const box = "space-y-3 rounded-xl border bg-white p-5 shadow-sm";
  return (
    <div className="mx-auto max-w-2xl space-y-4"><h1 className="text-xl font-bold">Settings</h1>
      {!owner && <p className="text-sm text-slate-500">Only the shop owner can change shop settings.</p>}
      <form onSubmit={save} className="space-y-4">
        <div className={box}><h2 className="font-semibold">Shop</h2>{f("name", "Shop name")}{f("address", "Address")}{f("mobile", "Contact mobile")}{f("email", "Email")}{f("gstin", "GSTIN")}{f("upi", "UPI ID shown to customers (e.g. shop@upi)")}</div>
        <div className={box}><h2 className="font-semibold">Invoices and inventory</h2>{f("prefix", "Invoice prefix (e.g. INV)")}{f("low", "Default low-stock threshold")}</div>
        <div className={box}><h2 className="font-semibold">Notifications</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!owner} checked={s.inapp} onChange={(e) => setS({ ...s, inapp: e.target.checked })} />In-app notifications</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!owner} checked={s.wa} onChange={(e) => setS({ ...s, wa: e.target.checked })} />WhatsApp notifications (preference only; sending is not connected)</label></div>
        <div className={box}><h2 className="font-semibold">Payments and WhatsApp</h2><p className="text-sm text-slate-600">UPI payment provider: <b>not configured</b>. WhatsApp Business: <b>not configured</b>. These need provider accounts and server-side credentials.</p></div>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}{msg && <p role="status" className="text-sm text-green-700">{msg}</p>}
        {owner && <button className="w-full rounded-lg bg-brand py-2.5 text-sm font-medium text-white">Save settings</button>}
      </form>
      <div className={box}><h2 className="font-semibold">Account</h2><p className="text-sm text-slate-600">{session?.user.email}</p>
        <div className="flex gap-2"><input aria-label="New password" type="password" autoComplete="new-password" placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputCls} /><button onClick={changePw} className="mt-1 rounded-lg border px-4 text-sm">Update</button></div>
        <button onClick={signOut} className="rounded-lg border px-4 py-2 text-sm">Log out</button></div>
      {owner && <PaymentQr />}
      <ThemePicker />
      {owner && shop && <Team shopId={shop.id} />}
    </div>);
}
