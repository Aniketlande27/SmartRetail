// TEMPLATE, NOT TESTED. Verifies Stripe's signature, then completes the order through settle_order_payment (idempotent, checks the amount).
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (whsec_...), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. Deploy with --no-verify-jwt.
import Stripe from "npm:stripe@17";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!);
Deno.serve(async (req) => {
  const body = await req.text();
  let event: Stripe.Event;
  try { event = await stripe.webhooks.constructEventAsync(body, req.headers.get("stripe-signature") ?? "", Deno.env.get("STRIPE_WEBHOOK_SECRET")!); }
  catch { return new Response("Bad signature", { status: 400 }); }
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return new Response("ignored");
  const s = event.data.object as Stripe.Checkout.Session;
  if (s.payment_status !== "paid" || !s.metadata?.order_id) return new Response("ignored");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { error } = await db.rpc("settle_order_payment", { p_order: s.metadata.order_id, p_provider: "stripe", p_reference: String(s.payment_intent ?? s.id), p_amount: (s.amount_total ?? 0) / 100 });
  if (error) { console.error(error.message); return new Response("error", { status: 500 }); } // Stripe retries; the SQL is idempotent
  return new Response("ok");
});
