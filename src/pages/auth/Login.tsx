import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "../../lib/supabase";
import AuthShell, { Field, btnCls, inputCls } from "./AuthShell";

const schema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
export default function Login() {
  const nav = useNavigate(); const [err, setErr] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const onSubmit = handleSubmit(async (v) => {
    setErr(""); const { error } = await supabase.auth.signInWithPassword(v);
    if (error) setErr("Email or password is incorrect, or the email is not confirmed yet."); else nav("/dashboard");
  });
  return (
    <AuthShell title="Log in">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" error={errors.email?.message}><input type="email" autoComplete="email" className={inputCls} {...register("email")} /></Field>
        <Field label="Password" error={errors.password?.message}><input type="password" autoComplete="current-password" className={inputCls} {...register("password")} /></Field>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button className={btnCls} disabled={isSubmitting}>{isSubmitting ? "Logging in…" : "Log in"}</button>
      </form>
      <div className="flex justify-between text-sm"><Link className="text-brand" to="/forgot-password">Forgot password?</Link><Link className="text-brand" to="/signup">Create account</Link></div>
    </AuthShell>);
}
