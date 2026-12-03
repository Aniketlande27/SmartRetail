import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";

type N = { id: string; type: string; title: string; body: string | null; is_read: boolean; created_at: string };
export default function Notifications() {
  const { shop } = useAuth(); const [rows, setRows] = useState<N[]>([]); const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!shop) return;
    const { data } = await supabase.from("notifications").select("*").eq("shop_id", shop.id).order("created_at", { ascending: false }).limit(100); if (data) setRows(data as N[]);
  }, [shop?.id]);
  useEffect(() => { load(); }, [load]);
  const read = async (n: N) => { setOpen(open === n.id ? null : n.id); if (!n.is_read) { await supabase.from("notifications").update({ is_read: true }).eq("id", n.id); load(); } };
  const all = async () => { if (shop) { await supabase.from("notifications").update({ is_read: true }).eq("shop_id", shop.id).eq("is_read", false); load(); } };
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div className="flex items-center justify-between"><h1 className="text-xl font-bold">Notifications</h1><button onClick={all} className="text-sm text-brand">Mark all as read</button></div>
      <ul className="divide-y rounded-xl border bg-white shadow-sm">{rows.map((n) => (
        <li key={n.id}><button onClick={() => read(n)} className="flex w-full items-start gap-3 p-4 text-left">
          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? "bg-transparent" : "bg-brand"}`} aria-label={n.is_read ? "Read" : "Unread"} />
          <span><span className="block text-sm font-medium">{n.title}</span><span className="block text-xs text-slate-500">{new Date(n.created_at).toLocaleString("en-IN")}</span>
            {open === n.id && <span className="mt-1 block text-sm">{n.body}</span>}</span></button></li>))}
        {!rows.length && <li className="p-8 text-center text-sm text-slate-500">No notifications yet. Low-stock and out-of-stock alerts appear here.</li>}</ul>
    </div>);
}
