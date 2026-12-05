import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../auth/AuthContext";
import AuthShell, { Field, btnCls, inputCls } from "./AuthShell";

const schema = z.object({ password: z.string().min(8, "Use at least 8 characters"), confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });
export default function ResetPassword() {
  const { session, loading } = useAuth(); const nav = useNavigate(); const [err, setErr] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const onSubmit = handleSubmit(async (v) => { const { error } = await supabase.auth.updateUser({ password: v.password }); if (error) setErr(error.message); else nav("/dashboard"); });
  return (
    <AuthShell title="Reset password" title2="Choose a new password">
      {!loading && !session ? <p className="text-sm">This reset link is invalid or has expired. <Link className="text-brand" to="/forgot-password">Request a new one</Link>.</p> :
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="New password" error={errors.password?.message}><input type="password" autoComplete="new-password" className={inputCls} {...register("password")} /></Field>
        <Field label="Confirm password" error={errors.confirm?.message}><input type="password" autoComplete="new-password" className={inputCls} {...register("confirm")} /></Field>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button className={btnCls} disabled={isSubmitting}>Save new password</button>
      </form>}
    </AuthShell>);
}
