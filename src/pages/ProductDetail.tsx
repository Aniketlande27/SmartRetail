import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { inr } from "../lib/demoData";
import Breadcrumbs from "../components/Breadcrumbs";

type P = { id: string; name: string; sku: string | null; barcode: string | null; description: string | null; image_path: string | null; purchase_price: number; selling_price: number; gst_rate: number; unit: string; min_stock: number; status: string;
  categories: { name: string } | null; inventory: { quantity: number } | { quantity: number }[] | null };
type Mv = { id: string; change: number; reason: string; created_at: string };
export default function ProductDetail() {
  const { id } = useParams(); const { shop } = useAuth(); const [p, setP] = useState<P | null | undefined>(undefined); const [mv, setMv] = useState<Mv[]>([]);
  useEffect(() => {
    if (!shop || !id) return;
    supabase.from("products").select("*, categories(name), inventory(quantity)").eq("id", id).eq("shop_id", shop.id).maybeSingle().then(({ data }) => setP((data as unknown as P) ?? null));
    supabase.from("stock_movements").select("id,change,reason,created_at").eq("product_id", id).order("created_at", { ascending: false }).limit(10).then(({ data }) => setMv((data ?? []) as Mv[]));
  }, [id, shop?.id]);
  if (p === undefined) return <p className="text-sm text-slate-500">Loading…</p>;
  if (p === null) return <><Breadcrumbs items={[["Products", "/products"], ["Not found"]]} /><p className="text-sm">Product not found.</p></>;
  const q = Number((Array.isArray(p.inventory) ? p.inventory[0]?.quantity : p.inventory?.quantity) ?? 0);
  const rows: [string, string][] = [["SKU", p.sku ?? "—"], ["Barcode", p.barcode ?? "—"], ["Category", p.categories?.name ?? "—"], ["Selling price", inr(p.selling_price)], ["Purchase price", inr(p.purchase_price)], ["GST", `${p.gst_rate}%`], ["Unit", p.unit], ["In stock", `${q} ${p.unit}`], ["Minimum stock", String(p.min_stock)], ["Status", p.status]];
  return (
    <div className="mx-auto max-w-2xl space-y-4"><Breadcrumbs items={[["Products", "/products"], [p.name]]} /><h1 className="text-xl font-bold">{p.name}</h1>
      <div className="flex flex-wrap gap-4 rounded-xl border bg-white p-4 shadow-sm">
        {p.image_path && <img src={supabase.storage.from("product-images").getPublicUrl(p.image_path).data.publicUrl} alt={p.name} loading="lazy" className="h-32 w-32 rounded-lg object-cover" />}
        <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2 text-sm">{rows.map(([a, b]) => <div key={a}><dt className="text-xs text-slate-500">{a}</dt><dd className="font-medium">{b}</dd></div>)}</dl></div>
      {p.description && <p className="text-sm text-slate-600">{p.description}</p>}
      <section className="rounded-xl border bg-white p-4 shadow-sm"><h2 className="mb-2 font-semibold">Recent stock movements</h2>
        <ul className="divide-y text-sm">{mv.map((m) => <li key={m.id} className="flex justify-between py-2"><span>{m.reason}</span><span className={m.change > 0 ? "text-green-600" : "text-red-600"}>{m.change > 0 ? "+" : ""}{m.change} · {new Date(m.created_at).toLocaleDateString("en-IN")}</span></li>)}{!mv.length && <li className="py-2 text-slate-500">No movements yet.</li>}</ul></section>
    </div>);
}
