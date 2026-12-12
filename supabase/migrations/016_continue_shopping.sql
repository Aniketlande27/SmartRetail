-- Lets the customer's order page find the shop's public page, for the Continue shopping button.
create or replace function order_shop_code(p_token text) returns text language sql stable security definer set search_path = public as $$
  select s.public_code from customer_orders o join shops s on s.id = o.shop_id where o.token = p_token $$;
revoke all on function order_shop_code(text) from public; grant execute on function order_shop_code(text) to anon, authenticated;
