-- =====================================================================
-- โหมดใช้คนเดียว: ไม่ต้องล็อกอิน
-- เว็บเรียก Supabase ด้วย anon key ตรงๆ ทุกคนที่รู้ URL ของเว็บจะมีสิทธิ์เท่าเจ้าของร้าน
-- ยังคงไว้: การเขียนบิลต้องผ่าน RPC เท่านั้น (คำนวณราคา/ยอด/เลขบิลที่ server) และห้ามลบบิลจริง
-- =====================================================================

-- บิลไม่ต้องผูกกับผู้ใช้แล้ว
alter table public.sales alter column cashier_id drop not null;

-- ---------- RPC: ตัดการเช็กผู้ใช้/บทบาทออก ----------
create or replace function public.create_sale(
  p_items jsonb,
  p_discount numeric,
  p_pay_method text,
  p_received numeric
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

  select count(*) into v_req from jsonb_array_elements(p_items);
  select count(*) into v_found
  from jsonb_array_elements(p_items) i
  join products p on p.id = (i->>'product_id')::uuid and p.is_active;
  if v_found <> v_req then raise exception 'product not available'; end if;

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

create or replace function public.void_sale(p_sale_id uuid, p_reason text default null)
returns public.sales
language plpgsql security definer set search_path = public as $$
declare v_sale public.sales;
begin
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

create or replace function public.restore_sale(p_sale_id uuid)
returns public.sales
language plpgsql security definer set search_path = public as $$
declare v_sale public.sales;
begin
  update sales
     set status = 'paid', void_reason = null, voided_at = null, voided_by = null
   where id = p_sale_id and status = 'void'
  returning * into v_sale;
  if v_sale.id is null then raise exception 'sale not found or not void'; end if;
  return v_sale;
end $$;

-- ---------- RLS: เปิดให้ anon (เว็บที่ไม่ได้ล็อกอิน) ----------
drop policy categories_select on public.categories;
drop policy categories_owner_write on public.categories;
drop policy products_select on public.products;
drop policy products_owner_write on public.products;
drop policy shop_settings_select on public.shop_settings;
drop policy shop_settings_owner_update on public.shop_settings;
drop policy sales_select on public.sales;
drop policy sale_items_select on public.sale_items;

create policy categories_all on public.categories for all to anon, authenticated using (true) with check (true);
create policy products_all on public.products for all to anon, authenticated using (true) with check (true);
create policy shop_settings_read on public.shop_settings for select to anon, authenticated using (true);
create policy shop_settings_update on public.shop_settings for update to anon, authenticated using (true) with check (true);
-- sales/sale_items: อ่านได้อย่างเดียว เขียนผ่าน RPC เท่านั้น
create policy sales_read on public.sales for select to anon, authenticated using (true);
create policy sale_items_read on public.sale_items for select to anon, authenticated using (true);

grant select, insert, update, delete on public.categories, public.products to anon;
grant select, update on public.shop_settings to anon;
grant select on public.sales, public.sale_items to anon;
revoke insert, update, delete, truncate on public.sales, public.sale_items from anon, authenticated;
revoke all on public.daily_counters from anon, authenticated;

grant execute on function
  public.create_sale(jsonb, numeric, text, numeric),
  public.void_sale(uuid, text),
  public.restore_sale(uuid),
  public.daily_summary(date),
  public.top_products(date, int),
  public.sales_by_day(date, int),
  public.bkk_today()
to anon;

-- ---------- Storage: anon จัดการรูปสินค้าได้ ----------
drop policy "product-images read" on storage.objects;
drop policy "product-images owner insert" on storage.objects;
drop policy "product-images owner update" on storage.objects;
drop policy "product-images owner delete" on storage.objects;

create policy "product-images read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'product-images');
create policy "product-images insert" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'product-images');
create policy "product-images update" on storage.objects for update to anon, authenticated
  using (bucket_id = 'product-images') with check (bucket_id = 'product-images');
create policy "product-images delete" on storage.objects for delete to anon, authenticated
  using (bucket_id = 'product-images');
