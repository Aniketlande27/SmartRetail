-- Authorised stock adjustment: only owners/managers; atomic; never negative; always logged.
create or replace function adjust_stock(p_shop uuid, p_product uuid, p_change numeric, p_reason text, p_note text default null)
returns numeric language plpgsql security definer set search_path = public as $$
declare old_q numeric; new_q numeric; mn numeric; pname text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from shop_members where shop_id = p_shop and user_id = auth.uid() and role in ('owner','manager')) then
    raise exception 'Only owners and managers can adjust stock'; end if;
  if p_change is null or p_change = 0 or abs(p_change) > 1000000 then raise exception 'Enter a valid quantity'; end if;
  if char_length(trim(coalesce(p_reason,''))) < 2 then raise exception 'Choose a reason'; end if;
  select i.quantity, p.min_stock, p.name into old_q, mn, pname from inventory i join products p on p.id = i.product_id
    where i.product_id = p_product and i.shop_id = p_shop for update of i;
  if not found then raise exception 'Product not found in this shop'; end if;
  new_q := old_q + p_change;
  if new_q < 0 then raise exception 'Not enough stock: only % available', old_q; end if;
  update inventory set quantity = new_q, updated_at = now() where product_id = p_product;
  insert into stock_movements (shop_id, product_id, change, reason, reference_type, created_by)
    values (p_shop, p_product, p_change, trim(p_reason) || coalesce(': ' || nullif(trim(p_note),''), ''), 'adjustment', auth.uid());
  insert into audit_logs (shop_id, user_id, action, details)
    values (p_shop, auth.uid(), 'stock_adjusted', jsonb_build_object('product', p_product, 'change', p_change, 'from', old_q, 'to', new_q));
  if new_q = 0 and old_q > 0 then
    insert into notifications (shop_id, type, title, body) values (p_shop, 'out_of_stock', pname || ' is out of stock', 'Quantity reached 0.');
  elsif new_q <= mn and old_q > mn then
    insert into notifications (shop_id, type, title, body) values (p_shop, 'low_stock', pname || ' is low on stock', new_q || ' left (minimum ' || mn || ').');
  end if;
  return new_q;
end $$;
revoke all on function adjust_stock(uuid,uuid,numeric,text,text) from public, anon;
grant execute on function adjust_stock(uuid,uuid,numeric,text,text) to authenticated;
