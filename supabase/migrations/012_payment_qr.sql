-- The shop owner uploads their own payment QR image; customers see the same image at checkout.
alter table shops add column if not exists payment_qr_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-qr', 'payment-qr', true, 1048576, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy pqr_ins on storage.objects for insert to authenticated with check (bucket_id = 'payment-qr' and is_shop_owner(((storage.foldername(name))[1])::uuid));
create policy pqr_upd on storage.objects for update to authenticated using (bucket_id = 'payment-qr' and is_shop_owner(((storage.foldername(name))[1])::uuid));
create policy pqr_del on storage.objects for delete to authenticated using (bucket_id = 'payment-qr' and is_shop_owner(((storage.foldername(name))[1])::uuid));

drop function if exists public_shop_info(text);
create function public_shop_info(p_code text) returns table (name text, upi_id text, address text, mobile text, payment_qr_path text)
language sql stable security definer set search_path = public as $$ select s.name, s.upi_id, s.address, s.mobile, s.payment_qr_path from shops s where s.public_code = p_code $$;
revoke all on function public_shop_info(text) from public; grant execute on function public_shop_info(text) to anon, authenticated;

create or replace function order_payment_info(p_token text) returns table (upi_id text, payment_qr_path text)
language sql stable security definer set search_path = public as $$
  select s.upi_id, s.payment_qr_path from customer_orders o join shops s on s.id = o.shop_id where o.token = p_token $$;
revoke all on function order_payment_info(text) from public; grant execute on function order_payment_info(text) to anon, authenticated;
