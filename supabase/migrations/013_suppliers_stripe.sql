-- ===== Supplier payment assistant (test mode only: no real money moves, use synthetic bank details) =====
alter table shop_settings add column if not exists weekly_budget numeric(12,2) not null default 50000 check (weekly_budget >= 0),
  add column if not exists cash_balance numeric(12,2), add column if not exists cash_buffer numeric(12,2) not null default 0 check (cash_buffer >= 0),
  add column if not exists amount_tolerance_pct numeric(5,2) not null default 0 check (amount_tolerance_pct between 0 and 20);

create table if not exists suppliers (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120), phone text,
  account_no text check (account_no is null or account_no ~ '^[0-9]{6,20}$'), ifsc text check (ifsc is null or ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'), upi_id text,
  is_demo boolean not null default false, created_at timestamptz default now(), unique (shop_id, name), unique (id, shop_id));
create table if not exists purchase_orders (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  supplier_id uuid not null references suppliers(id) on delete cascade, po_number text not null, amount numeric(12,2) not null check (amount > 0), description text,
  is_demo boolean not null default false, created_at timestamptz default now(), unique (shop_id, po_number));
create table if not exists supplier_invoices (id uuid primary key default gen_random_uuid(), seq bigint generated always as identity,
  shop_id uuid not null references shops(id) on delete cascade, supplier_id uuid not null references suppliers(id) on delete cascade,
  po_id uuid references purchase_orders(id) on delete set null, invoice_number text not null check (char_length(trim(invoice_number)) between 1 and 40),
  amount numeric(12,2) not null check (amount > 0), invoice_date date, payee_account text, payee_ifsc text, note text,
  status text not null default 'pending_check' check (status in ('pending_check','needs_approval','blocked','budget_stop','paid','rejected')),
  flags jsonb not null default '[]'::jsonb, expected_status text, approved_by uuid, is_demo boolean not null default false,
  created_by uuid, created_at timestamptz default now(), decided_at timestamptz);
create table if not exists supplier_payments (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  invoice_id uuid not null references supplier_invoices(id) on delete cascade, supplier_id uuid not null, amount numeric(12,2) not null,
  mode text not null default 'test' check (mode = 'test'), reference text not null, payee_account text, created_at timestamptz default now());
create table if not exists payment_log (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  invoice_id uuid references supplier_invoices(id) on delete set null, event text not null, message text not null, amount numeric(12,2),
  is_demo boolean not null default false, created_by uuid, created_at timestamptz default now());
create index if not exists si_shop_idx on supplier_invoices (shop_id, created_at desc);
create index if not exists sp_shop_idx on supplier_payments (shop_id, created_at desc);
create index if not exists pl_shop_idx on payment_log (shop_id, created_at desc);

alter table suppliers enable row level security; alter table purchase_orders enable row level security; alter table supplier_invoices enable row level security;
alter table supplier_payments enable row level security; alter table payment_log enable row level security;
create policy sup_sel on suppliers for select using (is_shop_member(shop_id));
create policy po_sel on purchase_orders for select using (is_shop_member(shop_id));
create policy sinv_sel on supplier_invoices for select using (is_shop_member(shop_id));
create policy spay_sel on supplier_payments for select using (is_shop_member(shop_id));
create policy plog_sel on payment_log for select using (is_shop_member(shop_id));
grant select on suppliers, purchase_orders, supplier_invoices, supplier_payments, payment_log to authenticated;

create or replace function sp_can_edit(p_shop uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from shop_members where shop_id = p_shop and user_id = auth.uid() and role in ('owner','manager')) $$;
create or replace function sp_log(p_shop uuid, p_invoice uuid, p_event text, p_msg text, p_amount numeric) returns void language sql security definer set search_path = public as
$$ insert into payment_log (shop_id, invoice_id, event, message, amount, created_by) values (p_shop, p_invoice, p_event, p_msg, p_amount, auth.uid()) $$;
create or replace function sp_week_spent(p_shop uuid) returns numeric language sql stable security definer set search_path = public as
$$ select coalesce(sum(amount), 0) from supplier_payments where shop_id = p_shop and created_at >= date_trunc('week', now()) $$;
revoke all on function sp_can_edit(uuid), sp_log(uuid,uuid,text,text,numeric), sp_week_spent(uuid) from public, anon, authenticated;

-- Test-mode payment. Re-checks the weekly budget at the moment of payment.
create or replace function sp_pay(p_invoice uuid, p_account text) returns void language plpgsql security definer set search_path = public as $$
declare i record; s record; st record;
begin
  select * into i from supplier_invoices where id = p_invoice for update;
  select * into st from shop_settings where shop_id = i.shop_id for update;
  if sp_week_spent(i.shop_id) + i.amount > st.weekly_budget then raise exception 'This payment would exceed the weekly budget'; end if;
  select * into s from suppliers where id = i.supplier_id;
  insert into supplier_payments (shop_id, invoice_id, supplier_id, amount, reference, payee_account)
    values (i.shop_id, i.id, i.supplier_id, i.amount, 'TEST-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), p_account);
  update supplier_invoices set status = 'paid', decided_at = now() where id = i.id;
  perform sp_log(i.shop_id, i.id, 'paid', 'Paid ₹' || i.amount || ' to ' || s.name || ' for invoice ' || i.invoice_number || ' (test mode, no real money moved).', i.amount);
end $$;

-- The rules engine. Only these fixed rules can release a payment; invoice text can never change them.
create or replace function sp_evaluate(p_invoice uuid) returns text language plpgsql security definer set search_path = public as $$
declare i record; s record; po record; st record; fl jsonb := '[]'; norm text; spent numeric; res text := 'needs_approval';
begin
  select * into i from supplier_invoices where id = p_invoice for update;
  select * into s from suppliers where id = i.supplier_id;
  select * into st from shop_settings where shop_id = i.shop_id for update;
  norm := lower(regexp_replace(i.invoice_number, '\s', '', 'g'));
  if exists (select 1 from supplier_invoices x where x.shop_id = i.shop_id and x.supplier_id = i.supplier_id and x.id <> i.id and x.seq < i.seq
      and lower(regexp_replace(x.invoice_number, '\s', '', 'g')) = norm and x.status not in ('rejected','blocked')) then
    fl := jsonb_build_array(jsonb_build_object('code', 'duplicate_invoice', 'message', 'Invoice ' || i.invoice_number || ' from ' || s.name || ' was already received. Payment blocked to avoid paying twice.'));
    update supplier_invoices set status = 'blocked', flags = fl where id = i.id;
    perform sp_log(i.shop_id, i.id, 'blocked', 'Blocked duplicate: invoice ' || i.invoice_number || ' from ' || s.name || ' (₹' || i.amount || ') was already received.', i.amount);
    return 'blocked';
  end if;
  if i.po_id is null then
    fl := fl || jsonb_build_array(jsonb_build_object('code', 'no_order', 'message', 'No matching purchase order was found for this invoice.'));
  else
    select * into po from purchase_orders where id = i.po_id;
    if abs(i.amount - po.amount) > po.amount * st.amount_tolerance_pct / 100 then
      fl := fl || jsonb_build_array(jsonb_build_object('code', 'amount_mismatch', 'message', 'The invoice is for ₹' || i.amount || ' but order ' || po.po_number || ' is for ₹' || po.amount || '.'));
    end if;
  end if;
  if s.account_no is null then
    fl := fl || jsonb_build_array(jsonb_build_object('code', 'no_bank_on_file', 'message', 'There are no bank details on file for ' || s.name || '.'));
  elsif (i.payee_account is not null and i.payee_account <> s.account_no) or (i.payee_ifsc is not null and s.ifsc is not null and i.payee_ifsc <> s.ifsc) then
    fl := fl || jsonb_build_array(jsonb_build_object('code', 'bank_details_changed', 'message', 'The invoice asks for payment to different bank details than the ones on file for ' || s.name || '. This is a common fraud pattern: confirm with the supplier by phone before approving.'));
  end if;
  if st.cash_balance is not null and st.cash_balance - i.amount < st.cash_buffer then
    fl := fl || jsonb_build_array(jsonb_build_object('code', 'cash_low', 'message', 'Paying ₹' || i.amount || ' would leave only ₹' || (st.cash_balance - i.amount) || ', below your safety buffer of ₹' || st.cash_buffer || '.'));
  end if;
  spent := sp_week_spent(i.shop_id);
  if spent + i.amount > st.weekly_budget then
    fl := fl || jsonb_build_array(jsonb_build_object('code', 'over_budget', 'message', 'Paying ₹' || i.amount || ' would take this week''s supplier payments to ₹' || (spent + i.amount) || ', above the weekly budget of ₹' || st.weekly_budget || '.'));
    res := 'budget_stop';
  end if;
  if jsonb_array_length(fl) = 0 then
    update supplier_invoices set flags = '[]'::jsonb where id = i.id;
    perform sp_pay(i.id, s.account_no);
    return 'paid';
  end if;
  update supplier_invoices set status = res, flags = fl where id = i.id;
  perform sp_log(i.shop_id, i.id, res, case when res = 'budget_stop' then 'Stopped by the weekly budget: invoice ' else 'Held for your approval: invoice ' end || i.invoice_number || ' from ' || s.name || ' (₹' || i.amount || '). ' || (fl->0->>'message'), i.amount);
  return res;
end $$;
revoke all on function sp_pay(uuid,text), sp_evaluate(uuid) from public, anon, authenticated;

create or replace function save_supplier(p_shop uuid, p_id uuid, p_name text, p_phone text, p_account text, p_ifsc text, p_upi text) returns uuid language plpgsql security definer set search_path = public as $$
declare o record; acct text := nullif(trim(coalesce(p_account, '')), ''); ifs text := nullif(upper(trim(coalesce(p_ifsc, ''))), ''); sid uuid;
begin
  if not sp_can_edit(p_shop) then raise exception 'Only owners and managers can manage suppliers'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Enter the supplier name'; end if;
  if p_id is null then
    insert into suppliers (shop_id, name, phone, account_no, ifsc, upi_id) values (p_shop, trim(p_name), nullif(trim(p_phone), ''), acct, ifs, nullif(trim(p_upi), '')) returning id into sid;
    perform sp_log(p_shop, null, 'supplier_added', 'Supplier ' || trim(p_name) || ' was added.', null);
  else
    select * into o from suppliers where id = p_id and shop_id = p_shop; if not found then raise exception 'Supplier not found'; end if;
    if (o.account_no is distinct from acct or o.ifsc is distinct from ifs) and not is_shop_owner(p_shop) then raise exception 'Only the owner can change bank details'; end if;
    update suppliers set name = trim(p_name), phone = nullif(trim(p_phone), ''), account_no = acct, ifsc = ifs, upi_id = nullif(trim(p_upi), '') where id = p_id;
    if o.account_no is distinct from acct or o.ifsc is distinct from ifs then perform sp_log(p_shop, null, 'bank_updated', 'The owner changed the bank details of ' || trim(p_name) || '.', null); end if;
    sid := p_id;
  end if;
  return sid;
end $$;

create or replace function create_purchase_order(p_shop uuid, p_supplier uuid, p_number text, p_amount numeric, p_desc text) returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if not sp_can_edit(p_shop) then raise exception 'Only owners and managers can create orders'; end if;
  if not exists (select 1 from suppliers where id = p_supplier and shop_id = p_shop) then raise exception 'Supplier not found'; end if;
  if char_length(trim(coalesce(p_number, ''))) < 1 or p_amount is null or p_amount <= 0 then raise exception 'Enter an order number and an amount above zero'; end if;
  insert into purchase_orders (shop_id, supplier_id, po_number, amount, description) values (p_shop, p_supplier, trim(p_number), p_amount, nullif(trim(p_desc), '')) returning id into pid;
  return pid;
end $$;

create or replace function submit_supplier_invoice(p_shop uuid, p_supplier uuid, p_number text, p_amount numeric, p_date date, p_po text, p_account text, p_ifsc text, p_note text, p_expected text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare po uuid; inv uuid; st text; acct text := nullif(trim(coalesce(p_account, '')), ''); ifs text := nullif(upper(trim(coalesce(p_ifsc, ''))), ''); s record;
begin
  if not sp_can_edit(p_shop) then raise exception 'Only owners and managers can submit supplier invoices'; end if;
  select * into s from suppliers where id = p_supplier and shop_id = p_shop; if not found then raise exception 'Supplier not found'; end if;
  if char_length(trim(coalesce(p_number, ''))) not between 1 and 40 then raise exception 'Enter the invoice number'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then raise exception 'Enter a valid amount'; end if;
  if acct is not null and acct !~ '^[0-9]{6,20}$' then raise exception 'Bank account must be 6 to 20 digits'; end if;
  if ifs is not null and ifs !~ '^[A-Z]{4}0[A-Z0-9]{6}$' then raise exception 'Invalid IFSC code'; end if;
  select id into po from purchase_orders where shop_id = p_shop and supplier_id = p_supplier and po_number = nullif(trim(coalesce(p_po, '')), '');
  insert into supplier_invoices (shop_id, supplier_id, po_id, invoice_number, amount, invoice_date, payee_account, payee_ifsc, note, expected_status, created_by)
    values (p_shop, p_supplier, po, trim(p_number), p_amount, p_date, acct, ifs, left(p_note, 300), p_expected, auth.uid()) returning id into inv;
  perform sp_log(p_shop, inv, 'received', 'Received invoice ' || trim(p_number) || ' from ' || s.name || ' for ₹' || p_amount || '.', p_amount);
  st := sp_evaluate(inv);
  return jsonb_build_object('id', inv, 'status', st, 'flags', (select flags from supplier_invoices where id = inv));
end $$;

create or replace function approve_supplier_invoice(p_invoice uuid, p_accept_new_bank boolean default false) returns void language plpgsql security definer set search_path = public as $$
declare i record; s record; acct text;
begin
  select * into i from supplier_invoices where id = p_invoice for update;
  if not found or not is_shop_owner(i.shop_id) then raise exception 'Only the shop owner can approve payments'; end if;
  if i.status <> 'needs_approval' then raise exception 'This invoice is not waiting for approval'; end if;
  select * into s from suppliers where id = i.supplier_id; acct := s.account_no;
  if i.flags @> '[{"code":"bank_details_changed"}]'::jsonb or i.flags @> '[{"code":"no_bank_on_file"}]'::jsonb then
    if not coalesce(p_accept_new_bank, false) or i.payee_account is null then raise exception 'Confirm the bank details with the supplier and accept them, or reject this invoice'; end if;
    update suppliers set account_no = i.payee_account, ifsc = coalesce(i.payee_ifsc, ifsc) where id = s.id; acct := i.payee_account;
    perform sp_log(i.shop_id, i.id, 'bank_updated', 'The owner accepted new bank details for ' || s.name || ' after checking with the supplier.', null);
  end if;
  update supplier_invoices set approved_by = auth.uid() where id = i.id;
  perform sp_log(i.shop_id, i.id, 'approved', 'The owner approved invoice ' || i.invoice_number || ' from ' || s.name || ' (₹' || i.amount || ').', i.amount);
  perform sp_pay(i.id, acct);
end $$;

create or replace function reject_supplier_invoice(p_invoice uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare i record; s record;
begin
  select * into i from supplier_invoices where id = p_invoice for update;
  if not found or not sp_can_edit(i.shop_id) then raise exception 'Invoice not found'; end if;
  if i.status not in ('needs_approval','budget_stop') then raise exception 'This invoice cannot be rejected now'; end if;
  select * into s from suppliers where id = i.supplier_id;
  update supplier_invoices set status = 'rejected', decided_at = now(), note = coalesce(nullif(left(trim(coalesce(p_reason, '')), 200), ''), note) where id = i.id;
  perform sp_log(i.shop_id, i.id, 'rejected', 'Rejected invoice ' || i.invoice_number || ' from ' || s.name || ' (₹' || i.amount || ').' || coalesce(' Reason: ' || nullif(left(trim(coalesce(p_reason, '')), 200), ''), ''), i.amount);
end $$;

create or replace function recheck_supplier_invoice(p_invoice uuid) returns text language plpgsql security definer set search_path = public as $$
declare i record;
begin
  select * into i from supplier_invoices where id = p_invoice for update;
  if not found or not sp_can_edit(i.shop_id) then raise exception 'Invoice not found'; end if;
  if i.status not in ('budget_stop','needs_approval') then raise exception 'Only held invoices can be re-checked'; end if;
  return sp_evaluate(p_invoice);
end $$;

create or replace function seed_demo_week(p_shop uuid) returns void language plpgsql security definer set search_path = public as $$
declare a uuid; b uuid; c uuid;
begin
  if not is_shop_owner(p_shop) then raise exception 'Only the owner can load demo data'; end if;
  if exists (select 1 from suppliers where shop_id = p_shop and is_demo) then raise exception 'Demo data is already loaded. Clear it first.'; end if;
  update shop_settings set weekly_budget = 40000, cash_balance = 100000, cash_buffer = 5000, amount_tolerance_pct = 0 where shop_id = p_shop;
  insert into suppliers (shop_id, name, phone, account_no, ifsc, is_demo) values (p_shop, 'Sharma Traders (DEMO)', '9000000001', '123450001100', 'HDFC0001234', true) returning id into a;
  insert into suppliers (shop_id, name, phone, account_no, ifsc, is_demo) values (p_shop, 'गणेश एजन्सी (DEMO)', '9000000002', '556670002200', 'SBIN0005678', true) returning id into b;
  insert into suppliers (shop_id, name, phone, account_no, ifsc, is_demo) values (p_shop, 'Patil Wholesale (DEMO)', '9000000003', '998870003300', 'ICIC0009999', true) returning id into c;
  insert into purchase_orders (shop_id, supplier_id, po_number, amount, description, is_demo) values
    (p_shop, a, 'DEMO-PO-101', 12000, 'Rice and sugar', true), (p_shop, b, 'DEMO-PO-102', 8500, 'Tea and biscuits', true), (p_shop, c, 'DEMO-PO-103', 15000, 'Cooking oil', true),
    (p_shop, a, 'DEMO-PO-104', 20000, 'Detergent and soap', true), (p_shop, b, 'DEMO-PO-105', 18000, 'Milk and snacks', true);
  perform submit_supplier_invoice(p_shop, a, 'INV-1001', 12000, current_date, 'DEMO-PO-101', '123450001100', 'HDFC0001234', 'Clean invoice', 'paid');
  perform submit_supplier_invoice(p_shop, b, 'INV-2001', 8500, current_date, 'DEMO-PO-102', '556670002200', 'SBIN0005678', 'Clean invoice', 'paid');
  perform submit_supplier_invoice(p_shop, a, 'INV-1001', 12000, current_date, 'DEMO-PO-101', '123450001100', 'HDFC0001234', 'Same invoice sent again', 'blocked');
  perform submit_supplier_invoice(p_shop, c, 'INV-3001', 16500, current_date, 'DEMO-PO-103', '998870003300', 'ICIC0009999', 'Amount differs from the order', 'needs_approval');
  perform submit_supplier_invoice(p_shop, b, 'INV-2002', 18000, current_date, 'DEMO-PO-105', '777770009900', 'HDFC0000001', 'New bank details request', 'needs_approval');
  perform submit_supplier_invoice(p_shop, a, 'INV-1002', 20000, current_date, 'DEMO-PO-104', '123450001100', 'HDFC0001234', 'Would exceed the weekly budget', 'budget_stop');
  update supplier_invoices set is_demo = true where shop_id = p_shop and supplier_id in (select id from suppliers where shop_id = p_shop and is_demo);
  update payment_log set is_demo = true where shop_id = p_shop and created_at >= now();
end $$;

create or replace function clear_demo_data(p_shop uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_shop_owner(p_shop) then raise exception 'Only the owner can clear demo data'; end if;
  delete from payment_log where shop_id = p_shop and is_demo;
  delete from suppliers where shop_id = p_shop and is_demo;
end $$;

revoke all on function save_supplier(uuid,uuid,text,text,text,text,text), create_purchase_order(uuid,uuid,text,numeric,text),
  submit_supplier_invoice(uuid,uuid,text,numeric,date,text,text,text,text,text), approve_supplier_invoice(uuid,boolean), reject_supplier_invoice(uuid,text),
  recheck_supplier_invoice(uuid), seed_demo_week(uuid), clear_demo_data(uuid) from public, anon;
grant execute on function save_supplier(uuid,uuid,text,text,text,text,text), create_purchase_order(uuid,uuid,text,numeric,text),
  submit_supplier_invoice(uuid,uuid,text,numeric,date,text,text,text,text,text), approve_supplier_invoice(uuid,boolean), reject_supplier_invoice(uuid,text),
  recheck_supplier_invoice(uuid), seed_demo_week(uuid), clear_demo_data(uuid) to authenticated;

-- ===== Stripe-ready customer orders: 'online' payments settled by a verified webhook =====
alter table customer_orders drop constraint if exists customer_orders_payment_method_check;
alter table customer_orders add constraint customer_orders_payment_method_check check (payment_method is null or payment_method in ('cash','upi','online'));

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
  inv := create_invoice(o.shop_id, 'order-' || o.id::text, o.customer_name, o.customer_mobile, case o.payment_method when 'upi' then 'UPI' when 'online' then 'Card' else 'Cash' end, 'paid', 0, its);
  update customer_orders set status = 'approved', invoice_id = inv, decided_at = now() where id = o.id;
  return inv;
end $$;
revoke all on function finalize_order(uuid) from public, anon, authenticated;

create or replace function settle_order_payment(p_order uuid, p_provider text, p_reference text, p_amount numeric) returns uuid language plpgsql security definer set search_path = public as $$
declare o record; inv uuid;
begin
  if coalesce(p_reference, '') = '' then raise exception 'Missing payment reference'; end if;
  select * into o from customer_orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if exists (select 1 from payments where provider = p_provider and provider_reference = p_reference) then return o.invoice_id; end if;
  if o.status <> 'pending' or coalesce(o.payment_method, '') not in ('upi', 'online') then raise exception 'Order is not awaiting an online payment'; end if;
  if p_amount <> coalesce(o.agreed_total, o.total) then raise exception 'Amount does not match the order'; end if;
  perform set_config('app.owner_confirmed', '1', true); perform set_config('app.system_actor', '1', true);
  inv := finalize_order(o.id);
  update payments set provider = p_provider, provider_reference = p_reference where invoice_id = inv and provider = 'manual';
  return inv;
end $$;
revoke all on function settle_order_payment(uuid,text,text,numeric) from public, anon, authenticated;
grant execute on function settle_order_payment(uuid,text,text,numeric) to service_role;
