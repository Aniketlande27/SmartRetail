-- Customer self-checkout. Anonymous users can only call the functions below, never read tables.
alter table shops add column if not exists public_code text unique default substr(replace(gen_random_uuid()::text,'-',''),1,12);
update shops set public_code = substr(replace(gen_random_uuid()::text,'-',''),1,12) where public_code is null;
alter table shops add column if not exists upi_id text check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,}@[A-Za-z]{2,}$');

create table if not exists customer_orders (
  id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  items jsonb not null, subtotal numeric(12,2) not null, tax numeric(12,2) not null, total numeric(12,2) not null,
  payment_method text not null check (payment_method in ('cash','upi')), customer_name text, customer_mobile text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reject_reason text, invoice_id uuid references invoices(id), created_at timestamptz default now(), decided_at timestamptz);
create index if not exists customer_orders_shop_idx on customer_orders (shop_id, status, created_at desc);
alter table customer_orders enable row level security;
create policy orders_sel on customer_orders for select using (is_shop_member(shop_id));
grant select on customer_orders to authenticated;

create or replace function public_shop_info(p_code text) returns table (name text, upi_id text)
language sql stable security definer set search_path = public as $$ select s.name, s.upi_id from shops s where s.public_code = p_code $$;

-- Availability only (true/false). Exact quantities are never returned.
create or replace function public_search_products(p_code text, p_q text)
returns table (id uuid, name text, unit text, price numeric, gst_rate numeric, available boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.unit, p.selling_price, p.gst_rate, coalesce(i.quantity, 0) > 0
  from shops s join products p on p.shop_id = s.id and p.status = 'active' left join inventory i on i.product_id = p.id
  where s.public_code = p_code and char_length(trim(p_q)) >= 1
    and p.name ilike '%' || replace(replace(replace(trim(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by 6 desc, p.name limit 20 $$;

create or replace function place_order(p_code text, p_items jsonb, p_method text, p_name text, p_mobile text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; it record; pr record; q numeric; gross numeric; tx numeric; sub numeric := 0; tsum numeric := 0; lines jsonb := '[]'; tot numeric; oid uuid; tok text;
begin
  select id, name into s from shops where public_code = p_code; if not found then raise exception 'Shop not found'; end if;
  if p_method not in ('cash','upi') then raise exception 'Choose cash or UPI'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Add 1 to 30 items'; end if;
  if coalesce(p_mobile,'') <> '' and p_mobile !~ '^[6-9][0-9]{9}$' then raise exception 'Invalid mobile number'; end if;
  if (select count(*) from customer_orders where shop_id = s.id and status = 'pending') >= 100 then raise exception 'The shop is busy. Please try again shortly.'; end if;
  if (select count(*) from customer_orders where shop_id = s.id and created_at > now() - interval '1 minute') >= 30 then raise exception 'Too many orders right now. Try again in a minute.'; end if;
  for it in select e.v from jsonb_array_elements(p_items) as e(v) loop
    q := (it.v->>'quantity')::numeric; if q is null or q <= 0 or q > 50 then raise exception 'Invalid quantity'; end if;
    select p.id, p.name, p.selling_price, p.gst_rate, coalesce(i.quantity, 0) as qty into pr from products p left join inventory i on i.product_id = p.id
      where p.id = (it.v->>'product_id')::uuid and p.shop_id = s.id and p.status = 'active';
    if not found then raise exception 'An item is no longer available'; end if;
    if pr.qty < q then raise exception '% is not available in that quantity', pr.name; end if;
    gross := round(q * pr.selling_price, 2); tx := round(gross * pr.gst_rate / 100, 2); sub := sub + gross; tsum := tsum + tx;
    lines := lines || jsonb_build_array(jsonb_build_object('product_id', pr.id, 'name', pr.name, 'quantity', q, 'unit_price', pr.selling_price, 'gst_rate', pr.gst_rate, 'line_total', gross + tx));
  end loop;
  tot := round(sub + tsum, 0); if tot <= 0 then raise exception 'Order total must be more than zero'; end if;
  insert into customer_orders (shop_id, items, subtotal, tax, total, payment_method, customer_name, customer_mobile)
    values (s.id, lines, sub, tsum, tot, p_method, nullif(left(trim(coalesce(p_name,'')), 80), ''), nullif(p_mobile, '')) returning id, token into oid, tok;
  insert into notifications (shop_id, type, title, body) values (s.id, 'order_request', 'New customer order: ₹' || tot,
    (case when p_method = 'upi' then 'Customer says the UPI payment is done. Check your UPI app, then approve. ' else 'Customer will pay cash at the counter. ' end) || 'Open Orders.');
  return jsonb_build_object('token', tok, 'total', tot);
end $$;

create or replace function get_order(p_token text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o record; sh record; inv record; its jsonb; invj jsonb := null;
begin
  select * into o from customer_orders where token = p_token; if not found then return null; end if;
  select name, address, mobile, gstin into sh from shops where id = o.shop_id;
  if o.invoice_id is not null then
    select invoice_number, created_at, subtotal, discount, tax, round_off, total into inv from invoices where id = o.invoice_id;
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'quantity', quantity, 'unit_price', unit_price, 'gst_rate', gst_rate, 'tax_amount', tax_amount, 'line_total', line_total)), '[]'::jsonb)
      into its from invoice_items where invoice_id = o.invoice_id;
    invj := to_jsonb(inv) || jsonb_build_object('items', its);
  end if;
  return jsonb_build_object('status', o.status, 'reject_reason', o.reject_reason, 'method', o.payment_method, 'total', o.total, 'items', o.items, 'shop', to_jsonb(sh), 'invoice', invj);
end $$;

create or replace function approve_order(p_order uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare o record; inv uuid; its jsonb;
begin
  select * into o from customer_orders where id = p_order for update;
  if not found or not is_shop_member(o.shop_id) then raise exception 'Order not found'; end if;
  if o.status <> 'pending' then raise exception 'This order was already handled'; end if;
  select jsonb_agg(jsonb_build_object('product_id', e.v->>'product_id', 'quantity', (e.v->>'quantity')::numeric)) into its from jsonb_array_elements(o.items) as e(v);
  perform set_config('app.owner_confirmed', '1', true);   -- the owner's approval is the payment confirmation
  inv := create_invoice(o.shop_id, 'order-' || o.id::text, o.customer_name, o.customer_mobile, case o.payment_method when 'upi' then 'UPI' else 'Cash' end, 'paid', 0, its);
  update customer_orders set status = 'approved', invoice_id = inv, decided_at = now() where id = o.id;
  return inv;
end $$;

create or replace function reject_order(p_order uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select * into o from customer_orders where id = p_order for update;
  if not found or not is_shop_member(o.shop_id) then raise exception 'Order not found'; end if;
  if o.status <> 'pending' then raise exception 'This order was already handled'; end if;
  update customer_orders set status = 'rejected', reject_reason = nullif(left(trim(coalesce(p_reason,'')), 200), ''), decided_at = now() where id = o.id;
end $$;

revoke all on function public_shop_info(text), public_search_products(text,text), place_order(text,jsonb,text,text,text), get_order(text) from public;
grant execute on function public_shop_info(text), public_search_products(text,text), place_order(text,jsonb,text,text,text), get_order(text) to anon, authenticated;
revoke all on function approve_order(uuid), reject_order(uuid,text) from public, anon;
grant execute on function approve_order(uuid), reject_order(uuid,text) to authenticated;
