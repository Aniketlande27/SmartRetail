grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on products, categories, customers to authenticated;
grant select on inventory, stock_movements, invoices, invoice_items, payments, audit_logs, shop_members to authenticated;
grant select, update on shops, shop_settings, profiles, notifications to authenticated;
