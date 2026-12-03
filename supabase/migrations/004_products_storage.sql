-- Barcodes must be unique per shop (lookup key for scanner billing in Phase 5)
create unique index if not exists products_shop_barcode_uq on products (shop_id, barcode) where barcode is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Files live under <shop_id>/<file>; only members of that shop may write.
create policy pimg_sel on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and is_shop_member(((storage.foldername(name))[1])::uuid));
create policy pimg_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and is_shop_member(((storage.foldername(name))[1])::uuid));
create policy pimg_upd on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and is_shop_member(((storage.foldername(name))[1])::uuid));
create policy pimg_del on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and is_shop_member(((storage.foldername(name))[1])::uuid));
