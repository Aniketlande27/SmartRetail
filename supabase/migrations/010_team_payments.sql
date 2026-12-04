-- Staff invites (no email needed: the owner shares a link)
create table if not exists shop_invites (
  id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  role text not null check (role in ('manager','cashier')), created_by uuid references auth.users(id),
  expires_at timestamptz not null default now() + interval '7 days', used_by uuid references auth.users(id), used_at timestamptz, created_at timestamptz default now());
alter table shop_invites enable row level security;
create policy invites_sel on shop_invites for select using (is_shop_owner(shop_id));
grant select on shop_invites to authenticated;

create or replace function create_invite(p_shop uuid, p_role text) returns text language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not is_shop_owner(p_shop) then raise exception 'Only the owner can invite staff'; end if;
  if p_role not in ('manager','cashier') then raise exception 'Choose manager or cashier'; end if;
  if (select count(*) from shop_invites where shop_id = p_shop and used_at is null and expires_at > now()) >= 20 then raise exception 'Too many open invites'; end if;
  insert into shop_invites (shop_id, role, created_by) values (p_shop, p_role, auth.uid()) returning token into t;
  insert into audit_logs (shop_id, user_id, action, details) values (p_shop, auth.uid(), 'invite_created', jsonb_build_object('role', p_role));
  return t;
end $$;

create or replace function accept_invite(p_token text) returns uuid language plpgsql security definer set search_path = public as $$
declare i record;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into i from shop_invites where token = p_token and used_at is null and expires_at > now() for update;
  if not found then raise exception 'This invite is invalid or has expired'; end if;
  insert into shop_members (shop_id, user_id, role) values (i.shop_id, auth.uid(), i.role) on conflict do nothing;
  update shop_invites set used_by = auth.uid(), used_at = now() where id = i.id;
  insert into audit_logs (shop_id, user_id, action, details) values (i.shop_id, auth.uid(), 'invite_accepted', jsonb_build_object('role', i.role));
  return i.shop_id;
end $$;

create or replace function shop_team(p_shop uuid) returns table (user_id uuid, email text, full_name text, role text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_shop_owner(p_shop) then raise exception 'Only the owner can view the team'; end if;
  return query select m.user_id, u.email::text, p.full_name, m.role from shop_members m join auth.users u on u.id = m.user_id left join profiles p on p.id = m.user_id
    where m.shop_id = p_shop order by m.created_at;
end $$;

create or replace function remove_member(p_shop uuid, p_user uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_shop_owner(p_shop) then raise exception 'Only the owner can remove staff'; end if;
  delete from shop_members where shop_id = p_shop and user_id = p_user and role <> 'owner';
  insert into audit_logs (shop_id, user_id, action, details) values (p_shop, auth.uid(), 'member_removed', jsonb_build_object('user', p_user));
end $$;

revoke all on function create_invite(uuid,text), accept_invite(text), shop_team(uuid), remove_member(uuid,uuid) from public, anon;
grant execute on function create_invite(uuid,text), accept_invite(text), shop_team(uuid), remove_member(uuid,uuid) to authenticated;

-- Provider-agnostic payment confirmation. Only the server (service role) may call it, after it has
-- verified the provider's webhook signature. Idempotent; the amount must equal what is still owed.
create or replace function confirm_payment(p_shop uuid, p_invoice uuid, p_provider text, p_reference text, p_amount numeric) returns void
language plpgsql security definer set search_path = public as $$
declare inv record;
begin
  if coalesce(p_reference, '') = '' then raise exception 'Missing payment reference'; end if;
  select * into inv from invoices where id = p_invoice and shop_id = p_shop for update;
  if not found then raise exception 'Invoice not found'; end if;
  if exists (select 1 from payments where provider = p_provider and provider_reference = p_reference) then return; end if;
  if p_amount <> inv.total - inv.amount_paid then raise exception 'Amount does not match the amount due'; end if;
  insert into payments (shop_id, invoice_id, provider, provider_reference, amount, status) values (p_shop, p_invoice, p_provider, p_reference, p_amount, 'success');
  update invoices set amount_paid = total, payment_status = 'paid' where id = p_invoice;
  insert into notifications (shop_id, type, title, body) values (p_shop, 'payment_received', 'Payment received for ' || inv.invoice_number, 'Amount ₹' || p_amount);
end $$;
revoke all on function confirm_payment(uuid,uuid,text,text,numeric) from public, anon, authenticated;
grant execute on function confirm_payment(uuid,uuid,text,text,numeric) to service_role;
