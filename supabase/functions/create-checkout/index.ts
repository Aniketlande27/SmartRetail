// TEMPLATE, NOT TESTED. Creates a Stripe Checkout Session for a customer order. The amount comes from the database, never from the browser.
// Secrets: STRIPE_SECRET_KEY, SITE_URL (e.g. https://your-domain), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. Deploy with --no-verify-jwt (customers are not logged in).
import Stripe from "npm:stripe@17";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const { token } = await req.json().catch(() => ({ token: "" }));
  if (typeof token !== "string" || token.length < 20) return new Response(JSON.stringify({ error: "bad token" }), { status: 400, headers: cors });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: o } = await db.from("customer_orders").select("id,status,total,agreed_total,shop_id").eq("token", token).maybeSingle();
  if (!o || !["pending", "agreed"].includes(o.status)) return new Response(JSON.stringify({ error: "not payable" }), { status: 409, headers: cors });
  const { data: shop } = await db.from("shops").select("name").eq("id", o.shop_id).maybeSingle();
  await db.from("customer_orders").update({ payment_method: "online", status: "pending" }).eq("id", o.id);
  const amount = Math.round(Number(o.agreed_total ?? o.total) * 100); // paise
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!);
  const site = Deno.env.get("SITE_URL")!;
  const session = await stripe.checkout.sessions.create({
    mode: "payment", currency: "inr", client_reference_id: o.id, metadata: { order_id: o.id },
    line_items: [{ quantity: 1, price_data: { currency: "inr", unit_amount: amount, product_data: { name: `Order at ${shop?.name ?? "shop"}` } } }],
    success_url: `${site}/o/${token}`, cancel_url: `${site}/o/${token}` });
  return new Response(JSON.stringify({ url: session.url }), { headers: { ...cors, "content-type": "application/json" } });
});
