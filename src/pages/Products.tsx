import { Link } from "react-router-dom";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Archive, ImagePlus, Pencil, Plus, RotateCcw, Search, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { inr } from "../lib/demoData";
import { Field, inputCls } from "./auth/AuthShell";

type Cat = { id: string; name: string };
type Prod = { id: string; name: string; sku: string | null; barcode: string | null; category_id: string | null; description: string | null;
  image_path: string | null; purchase_price: number; selling_price: number; gst_rate: number; unit: string; min_stock: number;
  status: "active" | "archived"; inventory: { quantity: number } | { quantity: number }[] | null };
const qtyOf = (p: Prod) => Number((Array.isArray(p.inventory) ? p.inventory[0]?.quantity : p.inventory?.quantity) ?? 0);
const state = (p: Prod) => (qtyOf(p) <= 0 ? "out" : qtyOf(p) <= p.min_stock ? "low" : "ok");
const UNITS = ["piece", "kg", "g", "litre", "ml", "pack", "box", "dozen"];
const money = z.string().regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount");
const schema = z.object({
  name: z.string().trim().min(2, "Enter the product name").max(120),
  sku: z.string().trim().max(40), barcode: z.string().trim().regex(/^[A-Za-z0-9-]{4,32}$/, "4-32 letters, digits or hyphens").or(z.literal("")),
  category_id: z.string(), description: z.string().max(500),
  purchase_price: money, selling_price: money,
  gst_rate: z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a valid rate").refine((v) => Number(v) <= 100, "Max 100"),
  unit: z.string().min(1), min_stock: z.string().regex(/^\d+(\.\d{1,3})?$/, "Enter a valid quantity"),
});
type FormVals = z.infer<typeof schema>;
const imgUrl = (path: string) => supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;

export default function Products() {
  const { shop } = useAuth();
  const [prods, setProds] = useState<Prod[]>([]); const [cats, setCats] = useState<Cat[]>([]);
  const [q, setQ] = useState(""); const [cat, setCat] = useState(""); const [sort, setSort] = useState("name");
  const [archived, setArchived] = useState(false); const [editing, setEditing] = useState<Prod | "new" | null>(null);
  const [newCat, setNewCat] = useState(""); const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    if (!shop) return;
    const [p, c] = await Promise.all([
      supabase.from("products").select("*, inventory(quantity)").eq("shop_id", shop.id).order("name"),
      supabase.from("categories").select("id,name").eq("shop_id", shop.id).order("name")]);
    if (p.error) setMsg(p.error.message); else setProds(p.data as Prod[]);
    if (c.data) setCats(c.data);
  }, [shop?.id]);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return prods.filter((p) => (p.status === "archived") === archived && (!cat || p.category_id === cat) &&
      (!t || p.name.toLowerCase().includes(t) || (p.sku ?? "").toLowerCase().includes(t) || (p.barcode ?? "").includes(t)))
      .sort((a, b) => sort === "price" ? a.selling_price - b.selling_price : sort === "stock" ? qtyOf(a) - qtyOf(b) : a.name.localeCompare(b.name));
  }, [prods, q, cat, sort, archived]);

  const setStatus = async (p: Prod, status: "active" | "archived") => {
    const { error } = await supabase.from("products").update({ status }).eq("id", p.id); if (error) setMsg(error.message); else load();
  };
  const addCat = async () => {
    const name = newCat.trim(); if (!name || !shop) return;
    const { error } = await supabase.from("categories").insert({ shop_id: shop.id, name });
    setMsg(error ? (error.code === "23505" ? "That category already exists." : error.message) : ""); setNewCat(""); load();
  };
  const delCat = async (c: Cat) => {
    const { error } = await supabase.from("categories").delete().eq("id", c.id);
    setMsg(error ? "Move or archive this category's products before deleting it." : ""); load();
  };
  const loadSample = async () => { if (!shop) return; setMsg(""); const { error } = await supabase.rpc("load_sample_data", { p_shop: shop.id }); if (error) setMsg(error.message); else load(); };
  const badge = { ok: "bg-green-100 text-green-700", low: "bg-orange-100 text-orange-700", out: "bg-red-100 text-red-700" } as const;
  const label = { ok: "In stock", low: "Low stock", out: "Out of stock" } as const;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Products</h1>
        {shop?.role === "owner" && !prods.length && <button onClick={loadSample} className="rounded-lg border bg-white px-4 py-2.5 text-sm font-medium">Load sample data</button>}
        <button onClick={() => setEditing("new")} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white"><Plus size={16} />Add product</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400" aria-hidden />
          <input aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, SKU or barcode" className="w-full rounded-lg border bg-white py-2.5 pl-9 pr-3 text-sm" /></div>
        <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-lg border bg-white px-3 text-sm"><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-lg border bg-white px-3 text-sm"><option value="name">Sort: Name</option><option value="price">Sort: Price</option><option value="stock">Sort: Stock</option></select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />Archived</label>
      </div>
      {msg && <p role="alert" className="text-sm text-red-600">{msg}</p>}
      <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs text-slate-500"><tr><th className="p-3">Product</th><th>Category</th><th>Barcode</th><th className="text-right">Price</th><th className="text-right">Stock</th><th>Status</th><th /></tr></thead>
          <tbody>{rows.map((p) => (
            <tr key={p.id} className="border-t">
              <td className="p-3"><div className="flex items-center gap-3">
                {p.image_path ? <img src={imgUrl(p.image_path)} alt={p.name} loading="lazy" className="h-10 w-10 rounded-lg object-cover" /> : <div className="h-10 w-10 rounded-lg bg-slate-100" aria-hidden />}
                <div><Link to={`/products/${p.id}`} className="font-medium text-brand">{p.name}</Link><div className="text-xs text-slate-500">{p.sku ?? ""}</div></div></div></td>
              <td>{cats.find((c) => c.id === p.category_id)?.name ?? "—"}</td><td>{p.barcode ?? "—"}</td>
              <td className="text-right">{inr(p.selling_price)}<span className="text-xs text-slate-500">/{p.unit}</span></td>
              <td className="text-right">{qtyOf(p)}</td>
              <td><span className={`rounded-full px-2 py-0.5 text-xs ${badge[state(p)]}`}>{label[state(p)]}</span></td>
              <td className="whitespace-nowrap p-3 text-right">
                <button aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)} className="rounded p-2 hover:bg-slate-100"><Pencil size={16} /></button>
                {p.status === "active" ? <button aria-label={`Archive ${p.name}`} onClick={() => confirm(`Archive ${p.name}? It stays in past bills.`) && setStatus(p, "archived")} className="rounded p-2 hover:bg-slate-100"><Archive size={16} /></button>
                  : <button aria-label={`Restore ${p.name}`} onClick={() => setStatus(p, "active")} className="rounded p-2 hover:bg-slate-100"><RotateCcw size={16} /></button>}
              </td></tr>))}
            {!rows.length && <tr><td colSpan={7} className="p-8 text-center text-slate-500">No products found.</td></tr>}</tbody>
        </table>
      </div>
      <details className="rounded-xl border bg-white p-4 shadow-sm"><summary className="cursor-pointer text-sm font-semibold">Manage categories</summary>
        <div className="mt-3 flex gap-2"><input aria-label="New category" value={newCat} onChange={(e) => setNewCat(e.target.value)} maxLength={60} placeholder="New category" className="flex-1 rounded-lg border px-3 py-2 text-sm" />
          <button onClick={addCat} className="rounded-lg bg-brand px-4 text-sm text-white">Add</button></div>
        <ul className="mt-3 flex flex-wrap gap-2">{cats.map((c) => <li key={c.id} className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm">{c.name}
          <button aria-label={`Delete ${c.name}`} onClick={() => confirm(`Delete category ${c.name}?`) && delCat(c)}><X size={14} /></button></li>)}</ul></details>
      {editing && shop && <ProductForm shopId={shop.id} cats={cats} prod={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>);
}

function ProductForm({ shopId, cats, prod, onClose, onSaved }: { shopId: string; cats: Cat[]; prod: Prod | null; onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<File | null>(null); const [err, setErr] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormVals>({ resolver: zodResolver(schema), defaultValues: {
    name: prod?.name ?? "", sku: prod?.sku ?? "", barcode: prod?.barcode ?? "", category_id: prod?.category_id ?? "", description: prod?.description ?? "",
    purchase_price: String(prod?.purchase_price ?? "0"), selling_price: prod ? String(prod.selling_price) : "", gst_rate: String(prod?.gst_rate ?? "0"),
    unit: prod?.unit ?? "piece", min_stock: String(prod?.min_stock ?? "10") } });
  const pick = (f?: File) => {
    if (!f) return setFile(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setErr("Use a JPG, PNG or WebP image.");
    if (f.size > 2 * 1024 * 1024) return setErr("Image must be under 2 MB.");
    setErr(""); setFile(f);
  };
  const onSubmit = handleSubmit(async (v) => {
    setErr(""); let image_path = prod?.image_path ?? null;
    if (file) {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${shopId}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type });
      if (up.error) return setErr(up.error.message); image_path = path;
    }
    const row = { name: v.name, sku: v.sku || null, barcode: v.barcode || null, category_id: v.category_id || null, description: v.description || null, image_path,
      purchase_price: Number(v.purchase_price), selling_price: Number(v.selling_price), gst_rate: Number(v.gst_rate), unit: v.unit, min_stock: Number(v.min_stock) };
    const { error } = prod ? await supabase.from("products").update(row).eq("id", prod.id) : await supabase.from("products").insert({ ...row, shop_id: shopId });
    if (error) return setErr(error.code === "23505" ? "This SKU or barcode is already used by another product." : error.message);
    onSaved();
  });
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-navy/40 p-4" role="dialog" aria-modal="true" aria-label={prod ? "Edit product" : "Add product"}>
      <form onSubmit={onSubmit} noValidate className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">{prod ? "Edit product" : "Add product"}</h2><button type="button" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
        <Field label="Product name" error={errors.name?.message}><input className={inputCls} {...register("name")} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU (optional)" error={errors.sku?.message}><input className={inputCls} {...register("sku")} /></Field>
          <Field label="Barcode (optional)" error={errors.barcode?.message}><input className={inputCls} inputMode="numeric" {...register("barcode")} /></Field>
          <Field label="Category"><select className={inputCls} {...register("category_id")}><option value="">None</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Unit"><select className={inputCls} {...register("unit")}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></Field>
          <Field label="Purchase price (₹)" error={errors.purchase_price?.message}><input inputMode="decimal" className={inputCls} {...register("purchase_price")} /></Field>
          <Field label="Selling price (₹)" error={errors.selling_price?.message}><input inputMode="decimal" className={inputCls} {...register("selling_price")} /></Field>
          <Field label="GST rate (%)" error={errors.gst_rate?.message}><input inputMode="decimal" className={inputCls} {...register("gst_rate")} /></Field>
          <Field label="Minimum stock" error={errors.min_stock?.message}><input inputMode="decimal" className={inputCls} {...register("min_stock")} /></Field>
        </div>
        <Field label="Description (optional)"><textarea rows={2} className={inputCls} {...register("description")} /></Field>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium"><ImagePlus size={18} aria-hidden />{file ? file.name : prod?.image_path ? "Replace image" : "Add image (JPG/PNG/WebP, max 2 MB)"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} /></label>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button disabled={isSubmitting} className="w-full rounded-lg bg-brand py-2.5 text-sm font-medium text-white disabled:opacity-60">{isSubmitting ? "Saving…" : "Save product"}</button>
        {!prod && <p className="text-xs text-slate-500">Opening stock starts at 0. Add stock from the Inventory page (Phase 4).</p>}
      </form>
    </div>);
}
