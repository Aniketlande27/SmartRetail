create or replace function is_shop_member(sid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from shop_members where shop_id = sid and user_id = auth.uid()) $$;
create or replace function is_shop_owner(sid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from shop_members where shop_id = sid and user_id = auth.uid() and role = 'owner') $$;

alter table profiles enable row level security; alter table shops enable row level security; alter table shop_members enable row level security;
alter table shop_settings enable row level security; alter table categories enable row level security; alter table products enable row level security;
alter table inventory enable row level security; alter table stock_movements enable row level security; alter table customers enable row level security;
alter table invoices enable row level security; alter table invoice_items enable row level security; alter table payments enable row level security;
alter table notifications enable row level security; alter table audit_logs enable row level security;

create policy profiles_sel on profiles for select using (id = auth.uid());
create policy profiles_upd on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy shops_sel on shops for select using (is_shop_member(id));
create policy shops_upd on shops for update using (is_shop_owner(id)) with check (is_shop_owner(id));
create policy members_sel on shop_members for select using (user_id = auth.uid());
create policy settings_sel on shop_settings for select using (is_shop_member(shop_id));
create policy settings_upd on shop_settings for update using (is_shop_owner(shop_id)) with check (is_shop_owner(shop_id));
-- members manage catalogue and customers directly
create policy cat_all on categories for all using (is_shop_member(shop_id)) with check (is_shop_member(shop_id));
create policy prod_all on products for all using (is_shop_member(shop_id)) with check (is_shop_member(shop_id));
create policy cust_all on customers for all using (is_shop_member(shop_id)) with check (is_shop_member(shop_id));
-- read-only from the client: written only by server-side functions (Phases 4-7)
create policy inv_sel on inventory for select using (is_shop_member(shop_id));
create policy mov_sel on stock_movements for select using (is_shop_member(shop_id));
create policy invc_sel on invoices for select using (is_shop_member(shop_id));
create policy item_sel on invoice_items for select using (is_shop_member(shop_id));
create policy pay_sel on payments for select using (is_shop_member(shop_id));
create policy audit_sel on audit_logs for select using (is_shop_owner(shop_id));
create policy notif_sel on notifications for select using (is_shop_member(shop_id));
create policy notif_upd on notifications for update using (is_shop_member(shop_id)) with check (is_shop_member(shop_id));
