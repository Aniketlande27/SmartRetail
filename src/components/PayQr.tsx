import { QRCodeSVG } from "qrcode.react";
import { supabase } from "../lib/supabase";

// Shows the shop's own uploaded payment QR when there is one, otherwise a QR generated from the shop's UPI ID.
export default function PayQr({ path, link, amount }: { path: string | null; link: string; amount: string }) {
  const src = path ? supabase.storage.from("payment-qr").getPublicUrl(path).data.publicUrl : "";
  return (
    <div className="space-y-2 text-center">
      {src ? <img src={src} alt="Shop payment QR code" className="mx-auto max-h-64 rounded-lg border bg-white p-2" /> : <QRCodeSVG value={link} size={180} className="mx-auto" />}
      <p className="text-sm font-semibold">Pay {amount}</p>
      <p className="text-xs text-slate-500">{src ? `Scan with any UPI app and enter exactly ${amount}.` : "Scan with any UPI app; the amount is filled in."} Then tap the button below. The shop will confirm your payment.</p>
    </div>);
}
