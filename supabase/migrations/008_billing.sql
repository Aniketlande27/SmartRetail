alter table invoices drop constraint if exists invoices_payment_status_check;
alter table invoices add constraint invoices_payment_status_check check (payment_status in ('pending','paid','partial','failed','cancelled'));
alter table invoices add column if not exists amount_paid numeric(12,2) not null default 0,
  add column if not exists round_off numeric(6,2) not null default 0,
  add column if not exists customer_name text, add column if not exists customer_mobile text;
alter table invoice_items add column if not exists discount_pct numeric(5,2) not null default 0,
  add column if not exists discount_amount numeric(12,2) not null default 0, add column if not exists tax_amount numeric(12,2) not null default 0;

-- The server recalculates every amount. Browser totals are never trusted.
create or replace function create_invoice(p_shop uuid, p_key text, p_customer_name text, p_customer_mobile text,
  p_method text, p_status text, p_paid numeric, p_items jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); mrole text; inv uuid; num bigint; prefix text; cust uuid; it record; prod record; pid uuid; pname text;
  qty numeric; price numeric; gst numeric; pct numeric; gross numeric; disc numeric; tax numeric;
  sub numeric := 0; dsum numeric := 0; tsum numeric := 0; raw numeric; tot numeric; paid numeric; old_q numeric; new_q numeric;
begin
  if uid is null and coalesce(current_setting('app.system_actor', true), '') = '1' then   -- set only by server-side payment settlement
    select user_id into uid from shop_members where shop_id = p_shop and role = 'owner' order by created_at limit 1;
  end if;
  if uid is null then raise exception 'Not signed in'; end if;
  select role into mrole from shop_members where shop_id = p_shop and user_id = uid;
  if mrole is null then raise exception 'Not a member of this shop'; end if;
  if char_length(coalesce(p_key,'')) < 8 then raise exception 'Missing request key'; end if;
  select id into inv from invoices where shop_id = p_shop and idempotency_key = p_key;
  if found then return inv; end if;   -- duplicate submit: return the existing invoice, deduct nothing
  if p_method not in ('Cash','UPI','Card','Other') then raise exception 'Choose a payment method'; end if;
  if p_status not in ('paid','pending','partial') then raise exception 'Invalid payment status'; end if;
  if p_method = 'UPI' and p_status <> 'pending' and coalesce(current_setting('app.owner_confirmed', true), '') <> '1' then raise exception 'UPI bills stay Pending until automatic payment confirmation is connected'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 100 then raise exception 'Add at least one item'; end if;
  if coalesce(p_customer_mobile,'') <> '' and p_customer_mobile !~ '^[6-9][0-9]{9}$' then raise exception 'Invalid customer mobile number'; end if;

  update shop_settings set next_invoice_number = next_invoice_number + 1 where shop_id = p_shop
    returning next_invoice_number - 1, invoice_prefix into num, prefix;
  if num is null then raise exception 'Shop settings missing'; end if;
  if coalesce(p_customer_mobile,'') <> '' then
    insert into customers (shop_id, name, mobile) values (p_shop, coalesce(nullif(trim(p_customer_name),''), 'Customer'), p_customer_mobile)
    on conflict (shop_id, mobile) do update set name = coalesce(nullif(trim(p_customer_name),''), customers.name) returning id into cust;
  end if;
  insert into invoices (shop_id, customer_id, invoice_number, idempotency_key, subtotal, total, payment_method, payment_status, created_by, customer_name, customer_mobile)
  values (p_shop, cust, prefix || '-' || lpad(num::text, 5, '0'), p_key, 0, 0, p_method, p_status, uid, nullif(trim(p_customer_name),''), nullif(p_customer_mobile,''))
  returning id into inv;

  for it in select e.v from jsonb_array_elements(p_items) as e(v) order by e.v->>'product_id' nulls last loop
    qty := (it.v->>'quantity')::numeric; pct := coalesce((it.v->>'discount_pct')::numeric, 0); pid := null;
    if qty is null or qty <= 0 or qty > 100000 then raise exception 'Invalid quantity'; end if;
    if pct < 0 or pct > 100 then raise exception 'Invalid discount'; end if;
    if nullif(it.v->>'product_id','') is not null then
      select p.id, p.name, p.selling_price, p.gst_rate, p.min_stock into prod from products p
        where p.id = (it.v->>'product_id')::uuid and p.shop_id = p_shop and p.status = 'active';
      if not found then raise exception 'A product on this bill is no longer available'; end if;
      pid := prod.id; pname := prod.name; price := prod.selling_price; gst := prod.gst_rate;
      if mrole in ('owner','manager') then   -- only owners/managers may override price or GST
        if it.v ? 'unit_price' then price := (it.v->>'unit_price')::numeric; end if;
        if it.v ? 'gst_rate' then gst := (it.v->>'gst_rate')::numeric; end if;
      end if;
      select quantity into old_q from inventory where product_id = pid and shop_id = p_shop for update;
      if old_q is null or old_q < qty then raise exception 'Not enough stock for %', pname; end if;
      new_q := old_q - qty;
      update inventory set quantity = new_q, updated_at = now() where product_id = pid;
      insert into stock_movements (shop_id, product_id, change, reason, reference_type, reference_id, created_by)
        values (p_shop, pid, -qty, 'Sale', 'invoice', inv, uid);
      if new_q = 0 then insert into notifications (shop_id, type, title, body) values (p_shop, 'out_of_stock', pname || ' is out of stock', 'Sold out on a bill.');
      elsif new_q <= prod.min_stock and old_q > prod.min_stock then
        insert into notifications (shop_id, type, title, body) values (p_shop, 'low_stock', pname || ' is low on stock', new_q || ' left (minimum ' || prod.min_stock || ').');
      end if;
    else
      if mrole not in ('owner','manager') then raise exception 'Only owners and managers can add custom items'; end if;
      pname := trim(coalesce(it.v->>'name','')); if char_length(pname) < 2 then raise exception 'Enter an item name'; end if;
      price := (it.v->>'unit_price')::numeric; gst := coalesce((it.v->>'gst_rate')::numeric, 0);
    end if;
    if price is null or price < 0 or gst < 0 or gst > 100 then raise exception 'Invalid price or GST'; end if;
    gross := round(qty * price, 2); disc := round(gross * pct / 100, 2); tax := round((gross - disc) * gst / 100, 2);
    insert into invoice_items (invoice_id, shop_id, product_id, name, quantity, unit_price, gst_rate, line_total, discount_pct, discount_amount, tax_amount)
      values (inv, p_shop, pid, pname, qty, price, gst, gross - disc + tax, pct, disc, tax);
    sub := sub + gross; dsum := dsum + disc; tsum := tsum + tax;
  end loop;

  raw := sub - dsum + tsum; tot := round(raw, 0);
  if tot <= 0 then raise exception 'Bill total must be more than zero'; end if;
  paid := case p_status when 'paid' then tot when 'partial' then coalesce(p_paid, 0) else 0 end;
  if p_status = 'partial' and (paid <= 0 or paid >= tot) then raise exception 'Partial amount must be above 0 and below the total'; end if;
  update invoices set subtotal = sub, discount = dsum, tax = tsum, round_off = tot - raw, total = tot, amount_paid = paid where id = inv;
  if paid > 0 then insert into payments (shop_id, invoice_id, provider, amount, status) values (p_shop, inv, 'manual', paid, 'success'); end if;
  insert into audit_logs (shop_id, user_id, action, details) values (p_shop, uid, 'invoice_created', jsonb_build_object('invoice', inv, 'total', tot));
  return inv;
end $$;
revoke all on function create_invoice(uuid,text,text,text,text,text,numeric,jsonb) from public, anon;
grant execute on function create_invoice(uuid,text,text,text,text,text,numeric,jsonb) to authenticated;
