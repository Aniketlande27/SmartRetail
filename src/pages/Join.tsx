import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthContext";
import AuthShell, { btnCls } from "./auth/AuthShell";

export default function Join() {
  const { token } = useParams(); const { session, loading, refreshShop, selectShop } = useAuth(); const nav = useNavigate(); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const join = async () => { setBusy(true); setErr(""); const { data, error } = await supabase.rpc("accept_invite", { p_token: token }); setBusy(false); if (error) return setErr(error.message); await refreshShop(); selectShop(data as string); nav("/dashboard"); };
  return (
    <AuthShell title="Join shop" title2="Join a shop team">
      {loading ? <p className="text-sm text-slate-500">Loading…</p> : session
        ? <><p className="text-sm">You have been invited to join a shop. Join as {session.user.email}?</p>{err && <p role="alert" className="text-sm text-red-600">{err}</p>}<button onClick={join} disabled={busy} className={btnCls}>{busy ? "Joining…" : "Join shop"}</button></>
        : <p className="text-sm">Please <Link className="text-brand" to="/login">log in</Link> or <Link className="text-brand" to="/signup">sign up</Link> first, then open this invite link again.</p>}
    </AuthShell>);
}
