-- =====================================================================
-- POS หน้าร้าน — schema เริ่มต้น
-- ตาราง, RPC, RLS, Realtime, Storage bucket + policy
-- เขตเวลาธุรกิจ: Asia/Bangkok
-- =====================================================================

-- ---------------------------------------------------------------------
-- helper: วันที่ธุรกิจวันนี้ตามเวลาไทย
-- ---------------------------------------------------------------------
create function public.bkk_today() returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'Asia/Bangkok')::date;
$$;

-- ===== profiles =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role text not null default 'staff' check (role in ('owner','staff')),
  created_at timestamptz not null default now()
);

-- สร้าง profile อัตโนมัติเมื่อมี user ใหม่
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, coalesce(new.email,''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'owner');
$$;

-- ===== categories =====
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 40),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ===== products =====
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  price numeric(10,2) not null check (price >= 0),
  category_id uuid references public.categories(id) on delete set null,
  image_path text,                             -- path ใน bucket product-images
  is_active boolean not null default true,     -- ซ่อนแทนการลบจริง
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.products (category_id);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- ===== sales (หัวบิล) =====
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  business_date date not null,   -- วันที่ตามเวลาไทย
  bill_no int not null,          -- เริ่ม 1 ใหม่ทุกวัน
  subtotal numeric(10,2) not null,
  discount numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  pay_method text not null check (pay_method in ('cash','transfer')),
  received numeric(10,2) not null,
  change numeric(10,2) not null,
  status text not null default 'paid' check (status in ('paid','void')),
  void_reason text,
  voided_at timestamptz,
  voided_by uuid references auth.users(id),
  cashier_id uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  unique (business_date, bill_no)
);
create index on public.sales (business_date);

-- ===== sale_items (รายการในบิล) — เก็บชื่อ/ราคา ณ ตอนขาย =====
create table public.sale_items (
  id bigint generated always as identity primary key,
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  unit_price numeric(10,2) not null,
  qty int not null check (qty > 0),
  line_total numeric(10,2) not null
);
create index on public.sale_items (sale_id);

-- ===== ตัวนับเลขบิลรายวัน =====
create table public.daily_counters (
  business_date date primary key,
  last_no int not null default 0
);

-- ===== ตั้งค่าร้าน (แถวเดียว) =====
create table public.shop_settings (
  id int primary key default 1 check (id = 1),
  shop_name text not null default 'ร้านของฉัน',
  promptpay_id text,             -- เผื่อเฟส 2
  receipt_footer text default 'ขอบคุณที่อุดหนุนค่ะ'
);
insert into public.shop_settings (id) values (1);

-- =====================================================================
-- 4.1 RPC: บันทึกการขาย (ทางเดียวที่เขียน sales ได้)
-- client ส่งมาแค่ product_id + qty ราคา/ยอด/เลขบิล คำนวณที่นี่ทั้งหมด
-- =====================================================================
create function public.create_sale(
  p_items jsonb,            -- [{ "product_id": "...", "qty": 2 }, ...]
  p_discount numeric,
  p_pay_method text,
  p_received numeric        -- ถ้าโอน ให้ส่ง null แล้วระบบตั้งเท่ากับยอดชำระ
) returns public.sales
language plpgsql security definer set search_path = public as $$
declare
  v_date date := (now() at time zone 'Asia/Bangkok')::date;
  v_no int;
  v_sub numeric(10,2) := 0;
  v_total numeric(10,2);
  v_recv numeric(10,2);
  v_sale public.sales;
  v_req int;
  v_found int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty cart';
  end if;
  if p_pay_method not in ('cash','transfer') then raise exception 'invalid pay method'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) i
    where coalesce((i->>'qty')::int, 0) <= 0
  ) then
    raise exception 'invalid qty';
  end if;

  -- ทุกรายการต้องเป็นสินค้าที่ยังขายอยู่ ไม่อย่างนั้นยอดจะไม่ตรงกับที่แคชเชียร์เห็น
  select count(*) into v_req from jsonb_array_elements(p_items);
  select count(*) into v_found
  from jsonb_array_elements(p_items) i
  join products p on p.id = (i->>'product_id')::uuid and p.is_active;
  if v_found <> v_req then raise exception 'product not available'; end if;

  -- ยอดก่อนลด จากราคาจริงในตาราง products
  select coalesce(sum(p.price * (i->>'qty')::int), 0) into v_sub
  from jsonb_array_elements(p_items) i
  join products p on p.id = (i->>'product_id')::uuid and p.is_active;

  v_total := greatest(v_sub - least(greatest(coalesce(p_discount,0),0), v_sub), 0);
  v_recv := case when p_pay_method = 'cash' then coalesce(p_received, v_total) else v_total end;
  if v_recv < v_total then raise exception 'insufficient cash'; end if;

  insert into daily_counters (business_date, last_no) values (v_date, 1)
  on conflict (business_date) do update set last_no = daily_counters.last_no + 1
  returning last_no into v_no;

  insert into sales (business_date, bill_no, subtotal, discount, total, pay_method, received, change, cashier_id)
  values (v_date, v_no, v_sub, v_sub - v_total, v_total, p_pay_method, v_recv, v_recv - v_total, auth.uid())
  returning * into v_sale;

  insert into sale_items (sale_id, product_id, name, unit_price, qty, line_total)
  select v_sale.id, p.id, p.name, p.price, (e.i->>'qty')::int, p.price * (e.i->>'qty')::int
  from jsonb_array_elements(p_items) with ordinality as e(i, ord)
  join products p on p.id = (e.i->>'product_id')::uuid and p.is_active
  order by e.ord;

  return v_sale;
end $$;

-- =====================================================================
-- 4.2 RPC อื่น
-- =====================================================================
create function public.void_sale(p_sale_id uuid, p_reason text default null)
returns public.sales
language plpgsql security definer set search_path = public as $$
declare v_sale public.sales;
begin
  if not public.is_owner() then raise exception 'owner only'; end if;
  update sales
     set status = 'void',
         void_reason = nullif(btrim(coalesce(p_reason,'')), ''),
         voided_at = now(),
         voided_by = auth.uid()
   where id = p_sale_id and status = 'paid'
  returning * into v_sale;
  if v_sale.id is null then raise exception 'sale not found or already void'; end if;
  return v_sale;
end $$;

create function public.restore_sale(p_sale_id uuid)
returns public.sales
language plpgsql security definer set search_path = public as $$
declare v_sale public.sales;
begin
  if not public.is_owner() then raise exception 'owner only'; end if;
  update sales
     set status = 'paid', void_reason = null, voided_at = null, voided_by = null
   where id = p_sale_id and status = 'void'
  returning * into v_sale;
  if v_sale.id is null then raise exception 'sale not found or not void'; end if;
  return v_sale;
end $$;

-- รายงาน: security invoker (ค่าเริ่มต้น) เพื่อให้ RLS ของ sales ทำงาน
-- staff เรียกวันย้อนหลังจะได้ 0 เพราะมองไม่เห็นแถว
create function public.daily_summary(p_date date)
returns table (
  net_total numeric,
  bill_count int,
  cash_total numeric,
  transfer_total numeric,
  avg_per_bill numeric,
  void_count int
)
language sql stable set search_path = public as $$
  select
    coalesce(sum(total) filter (where status = 'paid'), 0)::numeric,
    (count(*) filter (where status = 'paid'))::int,
    coalesce(sum(total) filter (where status = 'paid' and pay_method = 'cash'), 0)::numeric,
    coalesce(sum(total) filter (where status = 'paid' and pay_method = 'transfer'), 0)::numeric,
    coalesce(round(avg(total) filter (where status = 'paid'), 2), 0)::numeric,
    (count(*) filter (where status = 'void'))::int
  from sales
  where business_date = p_date;
$$;

create function public.top_products(p_date date, p_limit int default 8)
returns table (name text, qty bigint, amount numeric)
language sql stable set search_path = public as $$
  select si.name, sum(si.qty)::bigint, sum(si.line_total)::numeric
  from sale_items si
  join sales s on s.id = si.sale_id
  where s.business_date = p_date and s.status = 'paid'
  group by si.name
  order by 2 desc, 3 desc, 1
  limit greatest(coalesce(p_limit, 8), 1);
$$;

create function public.sales_by_day(p_end date, p_days int default 7)
returns table (day date, net_total numeric)
language sql stable set search_path = public as $$
  select g.d::date,
         coalesce(sum(s.total) filter (where s.status = 'paid'), 0)::numeric
  from generate_series(
         (p_end - (greatest(coalesce(p_days, 7), 1) - 1))::timestamp,
         p_end::timestamp,
         interval '1 day') as g(d)
  left join sales s on s.business_date = g.d::date
  group by g.d
  order by g.d;
$$;

-- =====================================================================
-- 4.3 Row Level Security
-- =====================================================================
alter table public.profiles       enable row level security;
alter table public.categories     enable row level security;
alter table public.products       enable row level security;
alter table public.sales          enable row level security;
alter table public.sale_items     enable row level security;
alter table public.daily_counters enable row level security;
alter table public.shop_settings  enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_owner());
create policy profiles_owner_insert on public.profiles for insert to authenticated
  with check (public.is_owner());
create policy profiles_owner_update on public.profiles for update to authenticated
  using (public.is_owner()) with check (public.is_owner());
create policy profiles_owner_delete on public.profiles for delete to authenticated
  using (public.is_owner());

-- categories / products / shop_settings: อ่านได้ทุกคนที่ล็อกอิน เขียนได้เฉพาะ owner
create policy categories_select on public.categories for select to authenticated using (true);
create policy categories_owner_write on public.categories for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

create policy products_select on public.products for select to authenticated using (true);
create policy products_owner_write on public.products for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

create policy shop_settings_select on public.shop_settings for select to authenticated using (true);
create policy shop_settings_owner_update on public.shop_settings for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- sales / sale_items: owner เห็นทั้งหมด staff เห็นเฉพาะวันนี้ (เวลาไทย)
-- ไม่มี policy insert/update/delete = เขียนตรงไม่ได้ ต้องผ่าน RPC
create policy sales_select on public.sales for select to authenticated
  using (public.is_owner() or business_date = public.bkk_today());

create policy sale_items_select on public.sale_items for select to authenticated
  using (exists (
    select 1 from public.sales s
    where s.id = sale_items.sale_id
      and (public.is_owner() or s.business_date = public.bkk_today())
  ));

-- daily_counters: ไม่มี policy เลย (client เข้าไม่ได้)

-- ตัดสิทธิ์ที่ไม่จำเป็นออกอีกชั้น (นอกจาก RLS)
revoke all on public.daily_counters from anon, authenticated;
revoke insert, update, delete, truncate on public.sales, public.sale_items from anon, authenticated;
revoke all on all tables in schema public from anon;

-- ฟังก์ชัน: ให้เฉพาะผู้ที่ล็อกอินเรียกได้
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.create_sale(jsonb, numeric, text, numeric),
  public.void_sale(uuid, text),
  public.restore_sale(uuid),
  public.daily_summary(date),
  public.top_products(date, int),
  public.sales_by_day(date, int),
  public.is_owner(),
  public.bkk_today()
to authenticated;

-- =====================================================================
-- Realtime: เครื่องอื่นเพิ่มเมนู/ขาย หน้าจอนี้อัปเดตเอง
-- =====================================================================
alter publication supabase_realtime add table public.products, public.categories, public.sales;

-- =====================================================================
-- 4.4 Storage: bucket รูปสินค้า (อ่านสาธารณะ, เขียนเฉพาะ owner)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 1048576, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "product-images read" on storage.objects for select to authenticated
  using (bucket_id = 'product-images');
create policy "product-images owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_owner());
create policy "product-images owner update" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_owner())
  with check (bucket_id = 'product-images' and public.is_owner());
create policy "product-images owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_owner());
