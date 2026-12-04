alter table invoice_items alter column discount_pct type numeric(8,4);
alter table customer_orders add column if not exists offer_total numeric(12,2), add column if not exists counter_total numeric(12,2), add column if not exists agreed_total numeric(12,2),
  add column if not exists negotiation jsonb not null default '[]'::jsonb;
alter table customer_orders alter column payment_method drop not null;
alter table customer_orders drop constraint if exists customer_orders_payment_method_check;
alter table customer_orders add constraint customer_orders_payment_method_check check (payment_method is null or payment_method in ('cash','upi'));
alter table customer_orders drop constraint if exists customer_orders_status_check;
alter table customer_orders add constraint customer_orders_status_check check (status in ('pending','approved','rejected','negotiating','countered','agreed'));

drop function if exists public_shop_info(text);
create function public_shop_info(p_code text) returns table (name text, upi_id text, address text, mobile text)
language sql stable security definer set search_path = public as $$ select s.name, s.upi_id, s.address, s.mobile from shops s where s.public_code = p_code $$;
revoke all on function public_shop_info(text) from public; grant execute on function public_shop_info(text) to anon, authenticated;

create or replace function order_lines(p_shop uuid, p_items jsonb, out lines jsonb, out sub numeric, out tsum numeric)
language plpgsql security definer set search_path = public as $$
declare it record; pr record; q numeric; gross numeric; tx numeric;
begin
  lines := '[]'; sub := 0; tsum := 0;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Add 1 to 30 items'; end if;
  for it in select e.v from jsonb_array_elements(p_items) as e(v) loop
    q := (it.v->>'quantity')::numeric; if q is null or q <= 0 or q > 50 then raise exception 'Invalid quantity'; end if;
    select p.id, p.name, p.selling_price, p.gst_rate, coalesce(i.quantity, 0) as qty into pr from products p left join inventory i on i.product_id = p.id
      where p.id = (it.v->>'product_id')::uuid and p.shop_id = p_shop and p.status = 'active';
    if not found then raise exception 'An item is no longer available'; end if;
    if pr.qty < q then raise exception '% is not available in that quantity', pr.name; end if;
    gross := round(q * pr.selling_price, 2); tx := round(gross * pr.gst_rate / 100, 2); sub := sub + gross; tsum := tsum + tx;
    lines := lines || jsonb_build_array(jsonb_build_object('product_id', pr.id, 'name', pr.name, 'quantity', q, 'unit_price', pr.selling_price, 'gst_rate', pr.gst_rate, 'line_total', gross + tx));
  end loop;
end $$;
revoke all on function order_lines(uuid, jsonb) from public, anon, authenticated;

create or replace function place_negotiation(p_code text, p_items jsonb, p_offer numeric, p_message text, p_name text, p_mobile text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; l record; tot numeric; tok text;
begin
  select id into s from shops where public_code = p_code; if not found then raise exception 'Shop not found'; end if;
  if coalesce(p_mobile,'') <> '' and p_mobile !~ '^[6-9][0-9]{9}$' then raise exception 'Invalid mobile number'; end if;
  if (select count(*) from customer_orders where shop_id = s.id and status in ('pending','negotiating','countered','agreed')) >= 100 then raise exception 'The shop is busy. Please try again shortly.'; end if;
  if (select count(*) from customer_orders where shop_id = s.id and created_at > now() - interval '1 minute') >= 30 then raise exception 'Too many orders right now. Try again in a minute.'; end if;
  select * into l from order_lines(s.id, p_items);
  tot := round(l.sub + l.tsum, 0);
  if p_offer is null or p_offer <> trunc(p_offer) or p_offer <= 0 or p_offer >= tot then raise exception 'Your offer must be a whole rupee amount below ₹%', tot; end if;
  insert into customer_orders (shop_id, items, subtotal, tax, total, status, offer_total, customer_name, customer_mobile, negotiation)
  values (s.id, l.lines, l.sub, l.tsum, tot, 'negotiating', p_offer, nullif(left(trim(coalesce(p_name,'')), 80), ''), nullif(p_mobile, ''),
    jsonb_build_array(jsonb_build_object('from', 'customer', 'amount', p_offer, 'text', left(trim(coalesce(p_message,'')), 200), 'at', now()))) returning token into tok;
  insert into notifications (shop_id, type, title, body) values (s.id, 'order_request', 'Price offer: ₹' || p_offer || ' (list ₹' || tot || ')', 'A customer wants to negotiate. Open Orders to reply.');
  return jsonb_build_object('token', tok, 'total', tot);
end $$;

create or replace function owner_respond(p_order uuid, p_action text, p_amount numeric, p_message text) returns void language plpgsql security definer set search_path = public as $$
declare o record; txt text := left(trim(coalesce(p_message,'')), 200);
begin
  select * into o from customer_orders where id = p_order for update;
  if not found or not is_shop_member(o.shop_id) then raise exception 'Order not found'; end if;
  if o.status <> 'negotiating' then raise exception 'This negotiation is not waiting for you'; end if;
  if p_action = 'accept' then
    update customer_orders set status = 'agreed', agreed_total = o.offer_total, negotiation = negotiation || jsonb_build_array(jsonb_build_object('from','shop','amount',o.offer_total,'text','Offer accepted','at',now())) where id = o.id;
  elsif p_action = 'counter' then
    if p_amount is null or p_amount <> trunc(p_amount) or p_amount < o.offer_total or p_amount >= o.total then raise exception 'Counter must be a whole amount from the offer up to below the list price'; end if;
    update customer_orders set status = 'countered', counter_total = p_amount, negotiation = negotiation || jsonb_build_array(jsonb_build_object('from','shop','amount',p_amount,'text',txt,'at',now())) where id = o.id;
  elsif p_action = 'decline' then
    update customer_orders set status = 'rejected', reject_reason = coalesce(nullif(txt,''), 'The shop could not accept your offer'), decided_at = now() where id = o.id;
  else raise exception 'Invalid action'; end if;
end $$;

create or replace function customer_respond(p_token text, p_action text, p_amount numeric, p_message text) returns void language plpgsql security definer set search_path = public as $$
declare o record; txt text := left(trim(coalesce(p_message,'')), 200);
begin
  select * into o from customer_orders where token = p_token for update;
  if not found or o.status <> 'countered' then raise exception 'Nothing to respond to'; end if;
  if p_action = 'accept' then
    update customer_orders set status = 'agreed', agreed_total = o.counter_total, negotiation = negotiation || jsonb_build_array(jsonb_build_object('from','customer','amount',o.counter_total,'text','Counter accepted','at',now())) where id = o.id;
  elsif p_action = 'offer' then
    if jsonb_array_length(o.negotiation) >= 8 then raise exception 'Too many rounds. Please accept or decline.'; end if;
    if p_amount is null or p_amount <> trunc(p_amount) or p_amount <= o.offer_total or p_amount >= o.counter_total then raise exception 'Your new offer must be a whole amount between ₹% and ₹%', o.offer_total, o.counter_total; end if;
    update customer_orders set status = 'negotiating', offer_total = p_amount, negotiation = negotiation || jsonb_build_array(jsonb_build_object('from','customer','amount',p_amount,'text',txt,'at',now())) where id = o.id;
    insert into notifications (shop_id, type, title, body) values (o.shop_id, 'order_request', 'New offer: ₹' || p_amount, 'A customer sent a new offer. Open Orders to reply.');
  elsif p_action = 'decline' then
    update customer_orders set status = 'rejected', reject_reason = 'The customer declined the price', decided_at = now() where id = o.id;
  else raise exception 'Invalid action'; end if;
end $$;

create or replace function choose_payment(p_token text, p_method text) returns void language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select * into o from customer_orders where token = p_token for update;
  if not found or o.status <> 'agreed' then raise exception 'This order is not ready for payment'; end if;
  if p_method not in ('cash','upi') then raise exception 'Choose cash or UPI'; end if;
  update customer_orders set status = 'pending', payment_method = p_method where id = o.id;
  insert into notifications (shop_id, type, title, body) values (o.shop_id, 'order_request', 'Negotiated order: ₹' || o.agreed_total,
    (case when p_method = 'upi' then 'Customer says the UPI payment is done. Check your UPI app, then approve. ' else 'Customer will pay cash at the counter. ' end) || 'Open Orders.');
end $$;

create or replace function get_order(p_token text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o record; sh record; inv record; its jsonb; invj jsonb := null;
begin
  select * into o from customer_orders where token = p_token; if not found then return null; end if;
  select name, address, mobile, gstin, upi_id into sh from shops where id = o.shop_id;
  if o.invoice_id is not null then
    select invoice_number, created_at, subtotal, discount, tax, round_off, total into inv from invoices where id = o.invoice_id;
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'quantity', quantity, 'unit_price', unit_price, 'gst_rate', gst_rate, 'tax_amount', tax_amount, 'line_total', line_total)), '[]'::jsonb)
      into its from invoice_items where invoice_id = o.invoice_id;
    invj := to_jsonb(inv) || jsonb_build_object('items', its);
  end if;
  return jsonb_build_object('status', o.status, 'reject_reason', o.reject_reason, 'method', o.payment_method, 'total', o.total, 'offer_total', o.offer_total, 'counter_total', o.counter_total,
    'agreed_total', o.agreed_total, 'negotiation', o.negotiation, 'items', o.items, 'shop', to_jsonb(sh), 'invoice', invj);
end $$;

-- Shared by owner approval and by the payment-gateway webhook. A negotiated price becomes a uniform % discount.
create or replace function finalize_order(p_order uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare o record; inv uuid; its jsonb; d numeric := 0; raw numeric;
begin
  select * into o from customer_orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status <> 'pending' then raise exception 'This order was already handled'; end if;
  if o.agreed_total is not null then
    raw := o.subtotal + o.tax;
    if o.agreed_total <= 0 or o.agreed_total > raw + 1 then raise exception 'Invalid agreed price'; end if;
    d := greatest(0, round(100 * (1 - o.agreed_total / raw), 4));
  end if;
  select jsonb_agg(jsonb_build_object('product_id', e.v->>'product_id', 'quantity', (e.v->>'quantity')::numeric, 'discount_pct', d)) into its from jsonb_array_elements(o.items) as e(v);
  inv := create_invoice(o.shop_id, 'order-' || o.id::text, o.customer_name, o.customer_mobile, case o.payment_method when 'upi' then 'UPI' else 'Cash' end, 'paid', 0, its);
  update customer_orders set status = 'approved', invoice_id = inv, decided_at = now() where id = o.id;
  return inv;
end $$;
revoke all on function finalize_order(uuid) from public, anon, authenticated;

create or replace function approve_order(p_order uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  select shop_id into sid from customer_orders where id = p_order;
  if sid is null or not is_shop_member(sid) then raise exception 'Order not found'; end if;
  perform set_config('app.owner_confirmed', '1', true);   -- the owner's approval is the payment confirmation
  return finalize_order(p_order);
end $$;

create or replace function reject_order(p_order uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select * into o from customer_orders where id = p_order for update;
  if not found or not is_shop_member(o.shop_id) then raise exception 'Order not found'; end if;
  if o.status in ('approved','rejected') then raise exception 'This order was already handled'; end if;
  update customer_orders set status = 'rejected', reject_reason = nullif(left(trim(coalesce(p_reason,'')), 200), ''), decided_at = now() where id = o.id;
end $$;

-- Server only (webhook, after signature verification): confirms the gateway payment and completes the order automatically.
create or replace function settle_order_payment(p_order uuid, p_provider text, p_reference text, p_amount numeric) returns uuid language plpgsql security definer set search_path = public as $$
declare o record; inv uuid;
begin
  if coalesce(p_reference,'') = '' then raise exception 'Missing payment reference'; end if;
  select * into o from customer_orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if exists (select 1 from payments where provider = p_provider and provider_reference = p_reference) then return o.invoice_id; end if;
  if o.status <> 'pending' or o.payment_method is distinct from 'upi' then raise exception 'Order is not awaiting a UPI payment'; end if;
  if p_amount <> coalesce(o.agreed_total, o.total) then raise exception 'Amount does not match the order'; end if;
  perform set_config('app.owner_confirmed', '1', true); perform set_config('app.system_actor', '1', true);
  inv := finalize_order(o.id);
  update payments set provider = p_provider, provider_reference = p_reference where invoice_id = inv and provider = 'manual';
  return inv;
end $$;
revoke all on function settle_order_payment(uuid,text,text,numeric) from public, anon, authenticated;
grant execute on function settle_order_payment(uuid,text,text,numeric) to service_role;

create or replace function record_manual_payment(p_invoice uuid, p_amount numeric) returns void language plpgsql security definer set search_path = public as $$
declare inv record; r text;
begin
  select * into inv from invoices where id = p_invoice for update; if not found then raise exception 'Invoice not found'; end if;
  select role into r from shop_members where shop_id = inv.shop_id and user_id = auth.uid();
  if coalesce(r,'') not in ('owner','manager') then raise exception 'Only owners and managers can record payments'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > inv.total - inv.amount_paid then raise exception 'Enter an amount up to the balance due'; end if;
  insert into payments (shop_id, invoice_id, provider, amount, status) values (inv.shop_id, p_invoice, 'manual', p_amount, 'success');
  update invoices set amount_paid = amount_paid + p_amount, payment_status = case when amount_paid + p_amount >= total then 'paid' else 'partial' end where id = p_invoice;
  insert into audit_logs (shop_id, user_id, action, details) values (inv.shop_id, auth.uid(), 'payment_recorded', jsonb_build_object('invoice', p_invoice, 'amount', p_amount));
end $$;

revoke all on function place_negotiation(text,jsonb,numeric,text,text,text), customer_respond(text,text,numeric,text), choose_payment(text,text) from public;
grant execute on function place_negotiation(text,jsonb,numeric,text,text,text), customer_respond(text,text,numeric,text), choose_payment(text,text) to anon, authenticated;
revoke all on function owner_respond(uuid,text,numeric,text), record_manual_payment(uuid,numeric), approve_order(uuid), reject_order(uuid,text) from public, anon;
grant execute on function owner_respond(uuid,text,numeric,text), record_manual_payment(uuid,numeric), approve_order(uuid), reject_order(uuid,text) to authenticated;
