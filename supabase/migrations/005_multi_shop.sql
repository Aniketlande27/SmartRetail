create or replace function my_shops()
returns table (id uuid, name text, role text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, m.role from shop_members m join shops s on s.id = m.shop_id
  where m.user_id = auth.uid() order by s.created_at
$$;
revoke all on function my_shops() from public, anon;
grant execute on function my_shops() to authenticated;

create or replace function create_shop(p_name text, p_owner text, p_mobile text, p_email text, p_address text, p_gstin text, p_category text)
returns uuid language plpgsql security definer set search_path = public as $$
declare sid uuid; g text := nullif(upper(trim(p_gstin)), '');
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if (select count(*) from shop_members where user_id = auth.uid() and role = 'owner') >= 5 then raise exception 'You can own up to 5 shops'; end if;
  if char_length(trim(coalesce(p_name,''))) < 2 then raise exception 'Shop name is too short'; end if;
  if char_length(trim(coalesce(p_owner,''))) < 2 then raise exception 'Owner name is too short'; end if;
  if p_mobile !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit Indian mobile number'; end if;
  if char_length(trim(coalesce(p_address,''))) < 5 then raise exception 'Enter the shop address'; end if;
  insert into shops (name, owner_name, mobile, email, address, gstin, business_category, created_by)
    values (trim(p_name), trim(p_owner), p_mobile, nullif(trim(p_email),''), trim(p_address), g, p_category, auth.uid()) returning id into sid;
  insert into shop_members (shop_id, user_id, role) values (sid, auth.uid(), 'owner');
  insert into shop_settings (shop_id) values (sid);
  insert into audit_logs (shop_id, user_id, action) values (sid, auth.uid(), 'shop_created');
  return sid;
end $$;
