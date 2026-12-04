// TEMPLATE, NOT TESTED. Shaped for Razorpay webhooks; adapt event names and fields to your provider's docs.
// Secrets (supabase secrets set ...): WEBHOOK_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. Never put these in frontend code.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function validSignature(body: string, sig: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  return mac.length === sig.length && mac === sig; // use a constant-time compare in production
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const body = await req.text();
  if (!(await validSignature(body, req.headers.get("x-razorpay-signature") ?? "", Deno.env.get("WEBHOOK_SECRET")!))) return new Response("Bad signature", { status: 401 });
  const evt = JSON.parse(body);
  if (evt.event !== "payment.captured") return new Response("ignored", { status: 200 });
  const p = evt.payload.payment.entity;                       // amount is in paise
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const amount = p.amount / 100;
  const { error } = p.notes?.order_id
    ? await db.rpc("settle_order_payment", { p_order: p.notes.order_id, p_provider: "razorpay", p_reference: p.id, p_amount: amount })
    : await db.rpc("confirm_payment", { p_shop: p.notes?.shop_id, p_invoice: p.notes?.invoice_id, p_provider: "razorpay", p_reference: p.id, p_amount: amount });
  if (error) { console.error(error.message); return new Response("error", { status: 500 }); } // provider will retry; the SQL is idempotent
  return new Response("ok", { status: 200 });
});
