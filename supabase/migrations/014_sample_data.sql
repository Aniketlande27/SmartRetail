-- One-click sample catalogue for testing. Owner only. Safe to run again: existing sample SKUs are skipped.
create or replace function load_sample_data(p_shop uuid) returns int language plpgsql security definer set search_path = public as $$
declare r record; cid uuid; pid uuid; n int := 0;
begin
  if not is_shop_owner(p_shop) then raise exception 'Only the owner can load sample data'; end if;
  for r in select * from (values
    ('Rice','Grocery','kg',60,48,5,120,30,'8901000000011','SAMPLE-001'),
    ('Sugar','Grocery','kg',45,38,5,18,25,'8901000000012','SAMPLE-002'),
    ('Cooking Oil','Grocery','litre',150,128,5,40,15,'8901000000013','SAMPLE-003'),
    ('Milk (500ml)','Dairy','pack',30,26,0,0,20,'8901000000014','SAMPLE-004'),
    ('Tea (250g)','Beverages','pack',120,98,5,9,12,'8901000000015','SAMPLE-005'),
    ('Biscuits','Snacks','pack',10,8,18,200,50,'8901000000016','SAMPLE-006'),
    ('Soap','Household','piece',35,28,18,64,20,'8901000000017','SAMPLE-007'),
    ('Detergent','Household','pack',110,90,18,0,10,'8901000000018','SAMPLE-008'),
    ('Salt (1kg)','Grocery','pack',25,20,0,80,20,'8901000000019','SAMPLE-009'),
    ('Atta (5kg)','Grocery','pack',250,215,0,35,10,'8901000000020','SAMPLE-010')
  ) as t(name, cat, unit, price, cost, gst, qty, minq, barcode, sku) loop
    insert into categories (shop_id, name) values (p_shop, r.cat) on conflict (shop_id, name) do nothing;
    select id into cid from categories where shop_id = p_shop and name = r.cat;
    pid := null;
    insert into products (shop_id, category_id, name, sku, barcode, purchase_price, selling_price, gst_rate, unit, min_stock)
      values (p_shop, cid, r.name, r.sku, r.barcode, r.cost, r.price, r.gst, r.unit, r.minq) on conflict do nothing returning id into pid;
    if pid is not null then
      update inventory set quantity = r.qty where product_id = pid;
      if r.qty > 0 then
        insert into stock_movements (shop_id, product_id, change, reason, reference_type, created_by) values (p_shop, pid, r.qty, 'Sample opening stock', 'adjustment', auth.uid());
      end if;
      n := n + 1;
    end if;
  end loop;
  insert into customers (shop_id, name, mobile) values (p_shop, 'Asha Patil (sample)', '9000000011'), (p_shop, 'Ravi Kumar (sample)', '9000000012'), (p_shop, 'Meena Joshi (sample)', '9000000013') on conflict (shop_id, mobile) do nothing;
  return n;
end $$;
revoke all on function load_sample_data(uuid) from public, anon;
grant execute on function load_sample_data(uuid) to authenticated;
