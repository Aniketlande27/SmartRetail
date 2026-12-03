import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "../../lib/supabase";
import AuthShell, { Field, btnCls, inputCls } from "./AuthShell";

const schema = z.object({ email: z.string().email("Enter a valid email") });
export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const onSubmit = handleSubmit(async ({ email }) => { await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` }); setSent(true); });
  return (
    <AuthShell title="Forgot password" title2="Reset your password">
      {sent ? <p className="text-sm">If an account exists for that email, a reset link is on its way.</p> :
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" error={errors.email?.message}><input type="email" className={inputCls} {...register("email")} /></Field>
        <button className={btnCls} disabled={isSubmitting}>Send reset link</button>
      </form>}
      <Link className="text-sm text-brand" to="/login">Back to log in</Link>
    </AuthShell>);
}
