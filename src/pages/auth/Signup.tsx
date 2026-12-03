import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "../../lib/supabase";
import AuthShell, { Field, btnCls, inputCls } from "./AuthShell";

const schema = z.object({ name: z.string().trim().min(2, "Enter your name"), email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters"), confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });
export default function Signup() {
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const onSubmit = handleSubmit(async (v) => {
    setErr("");
    const { data, error } = await supabase.auth.signUp({ email: v.email, password: v.password, options: { data: { full_name: v.name }, emailRedirectTo: `${location.origin}/login` } });
    if (error) return setErr(error.message);
    setMsg(data.session ? "Account created." : "Account created. Check your email to confirm it, then log in.");
  });
  return (
    <AuthShell title="Sign up" title2="Create your account">
      {msg ? <p className="text-sm text-green-700">{msg} <Link className="text-brand" to="/login">Go to log in</Link></p> :
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Your name" error={errors.name?.message}><input autoComplete="name" className={inputCls} {...register("name")} /></Field>
        <Field label="Email" error={errors.email?.message}><input type="email" autoComplete="email" className={inputCls} {...register("email")} /></Field>
        <Field label="Password" error={errors.password?.message}><input type="password" autoComplete="new-password" className={inputCls} {...register("password")} /></Field>
        <Field label="Confirm password" error={errors.confirm?.message}><input type="password" autoComplete="new-password" className={inputCls} {...register("confirm")} /></Field>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button className={btnCls} disabled={isSubmitting}>{isSubmitting ? "Creating…" : "Create account"}</button>
      </form>}
      <p className="text-sm">Already registered? <Link className="text-brand" to="/login">Log in</Link></p>
    </AuthShell>);
}
