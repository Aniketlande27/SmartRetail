import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";

export default function PaymentQr() {
  const { shop } = useAuth(); const [path, setPath] = useState<string | null>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (shop) supabase.from("shops").select("payment_qr_path").eq("id", shop.id).maybeSingle().then(({ data }) => setPath(data?.payment_qr_path ?? null)); }, [shop?.id]);
  if (!shop) return null;
  const url = path ? supabase.storage.from("payment-qr").getPublicUrl(path).data.publicUrl : "";
  const upload = async (f?: File) => {
    if (!f) return; setErr("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setErr("Use a JPG, PNG or WebP image.");
    if (f.size > 1024 * 1024) return setErr("The image must be under 1 MB.");
    setBusy(true); const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg"; const np = `${shop.id}/${crypto.randomUUID()}.${ext}`;
    const up = await supabase.storage.from("payment-qr").upload(np, f, { contentType: f.type });
    if (up.error) { setBusy(false); return setErr(up.error.message); }
    const { error } = await supabase.from("shops").update({ payment_qr_path: np }).eq("id", shop.id);
    if (!error && path) await supabase.storage.from("payment-qr").remove([path]);
    setBusy(false); if (error) return setErr(error.message); setPath(np);
  };
  const remove = async () => { if (!path || !confirm("Remove the payment QR?")) return; const { error } = await supabase.from("shops").update({ payment_qr_path: null }).eq("id", shop.id); if (error) return setErr(error.message); await supabase.storage.from("payment-qr").remove([path]); setPath(null); };
  return (
    <div className="space-y-3 rounded-xl border bg-white p-5 shadow-sm"><h2 className="font-semibold">Payment QR</h2>
      <p className="text-sm text-slate-600">Upload the UPI QR from your payment app. Staff and customers see this same QR when paying. Customers type the amount themselves, and you confirm each payment in your UPI app.</p>
      {url && <img src={url} alt="Your payment QR code" className="max-h-56 rounded-lg border p-2" />}
      <div className="flex flex-wrap items-center gap-3 text-sm"><label className="cursor-pointer rounded-lg border px-4 py-2 font-medium">{busy ? "Uploading…" : url ? "Replace QR" : "Upload QR"}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} /></label>
        {url && <button onClick={remove} className="text-red-600">Remove</button>}</div>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}</div>);
}
