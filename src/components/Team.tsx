import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type M = { user_id: string; email: string; full_name: string | null; role: string };
export default function Team({ shopId }: { shopId: string }) {
  const [m, setM] = useState<M[]>([]); const [role, setRole] = useState("cashier"); const [link, setLink] = useState(""); const [err, setErr] = useState(""); const [copied, setCopied] = useState(false);
  const load = useCallback(async () => { const { data, error } = await supabase.rpc("shop_team", { p_shop: shopId }); if (error) setErr(error.message); else setM(data as M[]); }, [shopId]);
  useEffect(() => { load(); }, [load]);
  const invite = async () => { setErr(""); const { data, error } = await supabase.rpc("create_invite", { p_shop: shopId, p_role: role }); if (error) return setErr(error.message); setLink(`${location.origin}/join/${data}`); setCopied(false); };
  const remove = async (u: string) => { if (!confirm("Remove this person from the shop?")) return; const { error } = await supabase.rpc("remove_member", { p_shop: shopId, p_user: u }); if (error) setErr(error.message); load(); };
  return (
    <div className="space-y-3 rounded-xl border bg-white p-5 shadow-sm"><h2 className="font-semibold">Team</h2>
      <ul className="divide-y text-sm">{m.map((x) => <li key={x.user_id} className="flex items-center justify-between py-2"><span>{x.full_name ?? x.email}<span className="ml-2 text-xs text-slate-500">{x.email} · {x.role}</span></span>
        {x.role !== "owner" && <button onClick={() => remove(x.user_id)} className="text-sm text-red-600">Remove</button>}</li>)}</ul>
      <div className="flex flex-wrap gap-2"><select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} className="rounded-lg border px-3 py-2 text-sm"><option value="cashier">Cashier (billing only)</option><option value="manager">Manager (stock and prices too)</option></select>
        <button onClick={invite} className="rounded-lg border px-4 py-2 text-sm">Create invite link</button></div>
      {link && <div className="space-y-1 text-sm"><p className="break-all rounded bg-slate-50 p-2 text-xs">{link}</p><button onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true))} className="text-brand">{copied ? "Copied" : "Copy link"}</button>
        <p className="text-xs text-slate-500">Valid for 7 days, works once. Send it only to the person you are inviting. They must log in (or sign up) first, then open the link.</p></div>}
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}</div>);
}
