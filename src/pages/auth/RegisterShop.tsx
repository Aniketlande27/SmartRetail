import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../auth/AuthContext";
import AuthShell, { Field, btnCls, inputCls } from "./AuthShell";

const CATS = ["Grocery / Kirana", "General store", "Clothing", "Electronics", "Medical / Pharmacy", "Stationery", "Other"];
const schema = z.object({
  name: z.string().trim().min(2, "Enter the shop name"), owner: z.string().trim().min(2, "Enter the owner name"),
  mobile: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"), email: z.string().email("Enter a valid email").or(z.literal("")),
  address: z.string().trim().min(5, "Enter the shop address"),
  gstin: z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid 15-character GSTIN").or(z.literal("")),
  category: z.string().min(1, "Choose a category"),
});

export default function RegisterShop() {
  const { shop, shopError, refreshShop, selectShop, signOut } = useAuth();
  const [params] = useSearchParams(); const isNew = params.get("new") === "1";
  const nav = useNavigate(); const [err, setErr] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { category: "" } });
  // Registration is only for first-time users, or when adding another shop on purpose.
  if (shop && !isNew) return <Navigate to="/dashboard" replace />;
  const onSubmit = handleSubmit(async (v) => {
    setErr("");
    const { data, error } = await supabase.rpc("create_shop", { p_name: v.name, p_owner: v.owner, p_mobile: v.mobile, p_email: v.email, p_address: v.address, p_gstin: v.gstin, p_category: v.category });
    if (error) return setErr(error.message);
    await refreshShop(); selectShop(data as string); nav("/dashboard");
  });
  return (
    <AuthShell title="Register shop" title2={isNew ? "Add another shop" : "Set up your shop"}>
      {shopError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Could not load your shops: {shopError}</p>}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Shop name" error={errors.name?.message}><input className={inputCls} {...register("name")} /></Field>
        <Field label="Owner name" error={errors.owner?.message}><input className={inputCls} {...register("owner")} /></Field>
        <Field label="Mobile number" error={errors.mobile?.message}><input inputMode="numeric" maxLength={10} className={inputCls} {...register("mobile")} /></Field>
        <Field label="Email (optional)" error={errors.email?.message}><input type="email" className={inputCls} {...register("email")} /></Field>
        <Field label="Shop address" error={errors.address?.message}><textarea rows={2} className={inputCls} {...register("address")} /></Field>
        <Field label="GSTIN (optional)" error={errors.gstin?.message}><input className={inputCls} {...register("gstin")} /></Field>
        <Field label="Business category" error={errors.category?.message}>
          <select className={inputCls} {...register("category")}><option value="">Select…</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select></Field>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        <button className={btnCls} disabled={isSubmitting}>{isSubmitting ? "Saving…" : "Create shop"}</button>
        <div className="flex justify-between text-sm">{isNew ? <Link to="/dashboard" className="text-brand">Cancel</Link> : <span />}<button type="button" onClick={signOut} className="text-brand">Log out</button></div>
      </form>
    </AuthShell>);
}
