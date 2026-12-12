-- Shop assistant: read-only analytics functions (membership checked, India time) + rate limit. The assistant can never write data.
create or replace function sales_analysis(p_shop uuid, p_days int) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(coalesce(p_days, 7), 1), 90); v_now timestamp := now() at time zone 'Asia/Kolkata'; st timestamp; pst timestamp;
begin
  if not is_shop_member(p_shop) then raise exception 'Not a member of this shop'; end if;
  st := date_trunc('day', v_now) - ((d - 1) || ' days')::interval; pst := st - (d || ' days')::interval;
  return jsonb_build_object(
    'days', d, 'from', to_char(st, 'YYYY-MM-DD'), 'to', to_char(v_now, 'YYYY-MM-DD'),
    'revenue', coalesce((select sum(total) from invoices where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata') >= st and payment_status in ('paid','pending','partial')), 0),
    'prev_revenue', coalesce((select sum(total) from invoices where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata') >= pst and (created_at at time zone 'Asia/Kolkata') < st and payment_status in ('paid','pending','partial')), 0),
    'bills', (select count(*) from invoices where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata') >= st and payment_status in ('paid','pending','partial')),
    'gst', coalesce((select sum(tax) from invoices where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata') >= st and payment_status in ('paid','pending','partial')), 0),
    'unpaid', coalesce((select sum(total - amount_paid) from invoices where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata') >= st and payment_status in ('pending','partial')), 0),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('date', to_char(g, 'YYYY-MM-DD'), 'revenue', coalesce(x.r, 0), 'bills', coalesce(x.c, 0)) order by g), '[]'::jsonb)
      from generate_series(st, date_trunc('day', v_now), interval '1 day') g
      left join (select (created_at at time zone 'Asia/Kolkata')::date dte, sum(total) r, count(*) c from invoices where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata') >= st and payment_status in ('paid','pending','partial') group by 1) x on x.dte = g::date),
    'top_products', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (select ii.name, sum(ii.quantity) as qty, sum(ii.line_total) as revenue from invoice_items ii join invoices i on i.id = ii.invoice_id
      where ii.shop_id = p_shop and (i.created_at at time zone 'Asia/Kolkata') >= st and i.payment_status in ('paid','pending','partial') group by ii.name order by sum(ii.line_total) desc limit 5) t),
    'by_method', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (select payment_method as method, sum(total) as revenue, count(*) as bills from invoices
      where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata') >= st and payment_status in ('paid','pending','partial') group by payment_method order by sum(total) desc) t));
end $$;

create or replace function shop_snapshot(p_shop uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r text; today timestamp := date_trunc('day', now() at time zone 'Asia/Kolkata');
begin
  if not is_shop_member(p_shop) then raise exception 'Not a member of this shop'; end if;
  select role into r from shop_members where shop_id = p_shop and user_id = auth.uid();
  return jsonb_build_object(
    'today_revenue', coalesce((select sum(total) from invoices where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata') >= today and payment_status in ('paid','pending','partial')), 0),
    'today_bills', (select count(*) from invoices where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata') >= today and payment_status in ('paid','pending','partial')),
    'orders_waiting', (select count(*) from customer_orders where shop_id = p_shop and status = 'pending'),
    'orders_negotiating', (select count(*) from customer_orders where shop_id = p_shop and status in ('negotiating','countered','agreed')),
    'out_of_stock', (select coalesce(jsonb_agg(x.n order by x.n), '[]'::jsonb) from (select p.name as n from products p left join inventory i on i.product_id = p.id where p.shop_id = p_shop and p.status = 'active' and coalesce(i.quantity, 0) <= 0 order by p.name limit 8) x),
    'low_stock', (select coalesce(jsonb_agg(x.n order by x.n), '[]'::jsonb) from (select p.name || ' (' || i.quantity || ')' as n from products p join inventory i on i.product_id = p.id where p.shop_id = p_shop and p.status = 'active' and i.quantity > 0 and i.quantity <= p.min_stock order by p.name limit 8) x),
    'unpaid_bills', (select count(*) from invoices where shop_id = p_shop and payment_status in ('pending','partial')),
    'unpaid_amount', coalesce((select sum(total - amount_paid) from invoices where shop_id = p_shop and payment_status in ('pending','partial')), 0),
    'customers', (select count(*) from customers where shop_id = p_shop),
    'supplier_waiting', case when r in ('owner','manager') then (select count(*) from supplier_invoices where shop_id = p_shop and status = 'needs_approval') else 0 end);
end $$;

create table if not exists assistant_usage (id bigint generated always as identity primary key, user_id uuid not null, shop_id uuid not null, created_at timestamptz not null default now());
alter table assistant_usage enable row level security;   -- no policies: nobody can read it directly
create or replace function assistant_hit(p_shop uuid) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_shop_member(p_shop) then return false; end if;
  delete from assistant_usage where created_at < now() - interval '2 days';
  if (select count(*) from assistant_usage where user_id = auth.uid() and created_at > now() - interval '10 minutes') >= 40 then return false; end if;
  insert into assistant_usage (user_id, shop_id) values (auth.uid(), p_shop); return true;
end $$;
revoke all on function sales_analysis(uuid,int), shop_snapshot(uuid), assistant_hit(uuid) from public, anon;
grant execute on function sales_analysis(uuid,int), shop_snapshot(uuid), assistant_hit(uuid) to authenticated;
