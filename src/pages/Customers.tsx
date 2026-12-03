import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Pencil, Plus, Search, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import { inr } from "../lib/demoData";
import { inputCls } from "./auth/AuthShell";

type Cust = { id: string; name: string; mobile: string | null; email: string | null };
type Inv = { id: string; customer_id: string | null; invoice_number: string; total: number; created_at: string };

export default function Customers() {
  const { shop } = useAuth();
  const [cs, setCs] = useState<Cust[]>([]); const [inv, setInv] = useState<Inv[]>([]); const [q, setQ] = useState(""); const [edit, setEdit] = useState<Cust | "new" | null>(null); const [sel, setSel] = useState<Cust | null>(null);
  const load = useCallback(async () => {
    if (!shop) return;
    const [c, i] = await Promise.all([supabase.from("customers").select("id,name,mobile,email").eq("shop_id", shop.id).order("name"),
      supabase.from("invoices").select("id,customer_id,invoice_number,total,created_at").eq("shop_id", shop.id).not("customer_id", "is", null).order("created_at", { ascending: false })]);
    if (c.data) setCs(c.data); if (i.data) setInv(i.data as Inv[]);
  }, [shop?.id]);
  useEffect(() => { load(); }, [load]);
  const stats = (id: string) => { const l = inv.filter((x) => x.customer_id === id); return { n: l.length, sum: l.reduce((s, x) => s + x.total, 0), last: l[0]?.created_at }; };
  const shown = useMemo(() => cs.filter((c) => { const t = q.trim().toLowerCase(); return !t || c.name.toLowerCase().includes(t) || (c.mobile ?? "").includes(t); }), [cs, q]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-bold">Customers</h1>
        <button onClick={() => setEdit("new")} className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white"><Plus size={16} />Add customer</button></div>
      <div className="relative max-w-md"><Search size={16} className="absolute left-3 top-3 text-slate-400" aria-hidden />
        <input aria-label="Search customers" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or mobile" className="w-full rounded-lg border bg-white py-2.5 pl-9 pr-3 text-sm" /></div>
      <div className="overflow-x-auto rounded-xl border bg-white shadow-sm"><table className="w-full min-w-[600px] text-sm">
        <thead className="text-left text-xs text-slate-500"><tr><th className="p-3">Name</th><th>Mobile</th><th className="text-right">Purchases</th><th className="text-right">Total spent</th><th>Last purchase</th><th /></tr></thead>
        <tbody>{shown.map((c) => { const s = stats(c.id); return (
          <tr key={c.id} className="border-t"><td className="p-3"><button className="font-medium text-brand" onClick={() => setSel(c)}>{c.name}</button></td><td>{c.mobile ?? "—"}</td>
            <td className="text-right">{s.n}</td><td className="text-right">{inr(s.sum)}</td><td>{s.last ? new Date(s.last).toLocaleDateString("en-IN") : "—"}</td>
            <td className="p-3 text-right"><button aria-label={`Edit ${c.name}`} onClick={() => setEdit(c)} className="rounded p-2 hover:bg-slate-100"><Pencil size={16} /></button></td></tr>); })}
          {!shown.length && <tr><td colSpan={6} className="p-8 text-center text-slate-500">No customers yet. They are added automatically when you enter a mobile number on a bill.</td></tr>}</tbody></table></div>
      {sel && <div className="rounded-xl border bg-white p-4 shadow-sm"><div className="flex justify-between"><h2 className="font-semibold">{sel.name} · purchase history</h2><button aria-label="Close" onClick={() => setSel(null)}><X size={18} /></button></div>
        <ul className="mt-2 divide-y text-sm">{inv.filter((x) => x.customer_id === sel.id).map((x) => <li key={x.id} className="flex justify-between py-2"><Link className="text-brand" to={`/invoice/${x.id}`}>{x.invoice_number}</Link>
          <span>{new Date(x.created_at).toLocaleDateString("en-IN")} · {inr(x.total)}</span></li>)}
          {!stats(sel.id).n && <li className="py-2 text-slate-500">No invoices yet.</li>}</ul></div>}
      {edit && shop && <CustForm shopId={shop.id} c={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>);
}

function CustForm({ shopId, c, onClose, onSaved }: { shopId: string; c: Cust | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ name: c?.name ?? "", mobile: c?.mobile ?? "", email: c?.email ?? "" }); const [err, setErr] = useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    if (v.name.trim().length < 2) return setErr("Enter the customer name.");
    if (v.mobile && !/^[6-9]\d{9}$/.test(v.mobile)) return setErr("Enter a valid 10-digit mobile number.");
    if (v.email && !/^\S+@\S+\.\S+$/.test(v.email)) return setErr("Enter a valid email.");
    const row = { name: v.name.trim(), mobile: v.mobile || null, email: v.email || null };
    const { error } = c ? await supabase.from("customers").update(row).eq("id", c.id) : await supabase.from("customers").insert({ ...row, shop_id: shopId });
    if (error) return setErr(error.code === "23505" ? "A customer with this mobile number already exists." : error.message); onSaved();
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/40 p-4" role="dialog" aria-modal="true" aria-label="Customer">
      <form onSubmit={save} className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex justify-between"><h2 className="font-bold">{c ? "Edit customer" : "Add customer"}</h2><button type="button" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
        {(["name", "mobile", "email"] as const).map((k) => <label key={k} className="block text-sm font-medium capitalize">{k}{k !== "name" && " (optional)"}<input value={v[k]} maxLength={k === "mobile" ? 10 : 120} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={inputCls} /></label>)}
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button className="w-full rounded-lg bg-brand py-2.5 text-sm font-medium text-white">Save</button></form></div>);
}
