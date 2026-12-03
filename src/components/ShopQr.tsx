import { useEffect, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Copy, Download } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";

const KEY = "sr_public_url";
const clean = (v: string) => { try { const u = new URL(v.trim()); return u.protocol === "http:" || u.protocol === "https:" ? u.origin : ""; } catch { return ""; } };
const isLocal = (u: string) => /^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(u);

export default function ShopQr() {
  const { shop } = useAuth();
  const [code, setCode] = useState(""); const [done, setDone] = useState(false); const [err, setErr] = useState("");
  const [base, setBase] = useState(() => { try { return clean(import.meta.env.VITE_PUBLIC_URL ?? "") || clean(localStorage.getItem(KEY) ?? "") || location.origin; } catch { return location.origin; } });
  const [draft, setDraft] = useState("");
  const devLocal = isLocal(location.origin); // on a deployed https domain the QR uses that domain automatically
  useEffect(() => { if (shop) supabase.from("shops").select("public_code").eq("id", shop.id).maybeSingle().then(({ data }) => setCode(data?.public_code ?? "")); }, [shop?.id]);
  if (!code) return null;
  const url = `${base}/s/${code}`;
  const save = () => { const o = clean(draft); if (!o) return setErr("Enter a full address starting with http:// or https://"); setErr(""); try { localStorage.setItem(KEY, o); } catch { /* ignore */ } setBase(o); setDraft(""); };
  const download = () => { const c = document.getElementById("shop-qr") as HTMLCanvasElement; const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = `${shop?.name ?? "shop"}-order-qr.png`; a.click(); };
  return (
    <section className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-4">
        <QRCodeCanvas id="shop-qr" value={url} size={140} marginSize={2} />
        <div className="min-w-[200px] flex-1 space-y-2"><h2 className="font-semibold">Customer order QR</h2>
          <p className="text-sm text-slate-600">Customers scan this to search items and send you an order, with no login.</p>
          <p className="break-all text-xs text-slate-500">{url}</p>
          <div className="flex gap-2 text-sm"><button onClick={download} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2"><Download size={14} />Download QR</button>
            <button onClick={() => navigator.clipboard.writeText(url).then(() => setDone(true))} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2"><Copy size={14} />{done ? "Copied" : "Copy link"}</button></div></div>
      </div>
      {isLocal(base) && <p role="alert" className="rounded-lg bg-orange-50 p-3 text-sm text-orange-800">This QR points to your own computer ({base}), so customers' phones cannot open it. Enter a public address below (a tunnel link, your computer's Wi-Fi address, or your deployed domain), and the QR will update.</p>}
      {devLocal && <div className="flex flex-wrap gap-2"><input aria-label="Public address of this app" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="https://your-public-address" className="min-w-[220px] flex-1 rounded-lg border px-3 py-2 text-sm" />
        <button onClick={save} className="rounded-lg bg-brand px-4 text-sm font-medium text-white">Update QR</button></div>}
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
    </section>);
}
