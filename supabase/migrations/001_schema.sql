create extension if not exists pgcrypto;
create or replace function set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

create table profiles (id uuid primary key references auth.users(id) on delete cascade, full_name text, mobile text,
  created_at timestamptz default now(), updated_at timestamptz default now());
create table shops (id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120), owner_name text not null,
  mobile text not null check (mobile ~ '^[6-9][0-9]{9}$'), email text, address text not null,
  gstin text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  logo_path text, business_category text, created_by uuid references auth.users(id),
  created_at timestamptz default now(), updated_at timestamptz default now());
create table shop_members (shop_id uuid references shops(id) on delete cascade, user_id uuid references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','manager','cashier')), created_at timestamptz default now(),
  primary key (shop_id, user_id));
create table shop_settings (shop_id uuid primary key references shops(id) on delete cascade,
  low_stock_default int not null default 10 check (low_stock_default >= 0), invoice_prefix text not null default 'INV',
  next_invoice_number bigint not null default 1, notify_inapp boolean not null default true, notify_whatsapp boolean not null default false,
  updated_at timestamptz default now());
create table categories (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  name text not null, created_at timestamptz default now(), unique (shop_id, name), unique (id, shop_id));
create table products (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  category_id uuid, name text not null, sku text, barcode text, description text, image_path text,
  purchase_price numeric(12,2) not null default 0 check (purchase_price >= 0), selling_price numeric(12,2) not null check (selling_price >= 0),
  gst_rate numeric(5,2) not null default 0 check (gst_rate between 0 and 100), unit text not null default 'piece',
  min_stock numeric(12,3) not null default 10 check (min_stock >= 0), status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz default now(), updated_at timestamptz default now(),
  unique (shop_id, sku), unique (id, shop_id),
  foreign key (category_id, shop_id) references categories(id, shop_id));
create table inventory (product_id uuid primary key references products(id) on delete cascade, shop_id uuid not null references shops(id) on delete cascade,
  quantity numeric(12,3) not null default 0 check (quantity >= 0), updated_at timestamptz default now());
create table stock_movements (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  product_id uuid not null references products(id), change numeric(12,3) not null, reason text not null,
  reference_type text, reference_id uuid, created_by uuid references auth.users(id), created_at timestamptz default now());
create table customers (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  name text not null, mobile text check (mobile is null or mobile ~ '^[6-9][0-9]{9}$'), email text,
  created_at timestamptz default now(), updated_at timestamptz default now(), unique (shop_id, mobile));
create table invoices (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  customer_id uuid references customers(id), invoice_number text not null, idempotency_key text not null,
  subtotal numeric(12,2) not null, discount numeric(12,2) not null default 0, tax numeric(12,2) not null default 0, total numeric(12,2) not null,
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','cancelled')), payment_method text,
  created_by uuid references auth.users(id), created_at timestamptz default now(),
  unique (shop_id, invoice_number), unique (shop_id, idempotency_key));
create table invoice_items (id uuid primary key default gen_random_uuid(), invoice_id uuid not null references invoices(id) on delete cascade,
  shop_id uuid not null references shops(id) on delete cascade, product_id uuid references products(id), name text not null,
  quantity numeric(12,3) not null check (quantity > 0), unit_price numeric(12,2) not null, gst_rate numeric(5,2) not null default 0, line_total numeric(12,2) not null);
create table payments (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  invoice_id uuid not null references invoices(id), provider text not null, provider_reference text, amount numeric(12,2) not null,
  status text not null default 'pending' check (status in ('pending','success','failed')), created_at timestamptz default now(),
  unique (provider, provider_reference));
create table notifications (id uuid primary key default gen_random_uuid(), shop_id uuid not null references shops(id) on delete cascade,
  type text not null, title text not null, body text, is_read boolean not null default false, created_at timestamptz default now());
create table audit_logs (id uuid primary key default gen_random_uuid(), shop_id uuid references shops(id) on delete cascade,
  user_id uuid, action text not null, details jsonb, created_at timestamptz default now());

create index on shop_members (user_id);
create index on products (shop_id, name); create index on categories (shop_id);
create index on stock_movements (shop_id, product_id, created_at desc); create index on customers (shop_id, name);
create index on invoices (shop_id, created_at desc); create index on invoice_items (invoice_id);
create index on payments (shop_id, invoice_id); create index on notifications (shop_id, is_read, created_at desc);

create trigger t_shops_u before update on shops for each row execute function set_updated_at();
create trigger t_products_u before update on products for each row execute function set_updated_at();
create trigger t_customers_u before update on customers for each row execute function set_updated_at();
create trigger t_profiles_u before update on profiles for each row execute function set_updated_at();
