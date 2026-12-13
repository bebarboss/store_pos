# สเปกระบบ POS หน้าร้าน (iPad) + Supabase

> เอกสารนี้ใช้สั่ง Claude Code ให้สร้างระบบ POS ทั้งระบบ อ่านให้จบก่อนเริ่ม แล้วทำตามลำดับใน "ขั้นตอนการทำงาน" ท้ายไฟล์
> ภาษาใน UI: **ไทยทั้งหมด** · สกุลเงิน: บาท (฿) · เขตเวลา: **Asia/Bangkok**

---

## 1. เป้าหมาย

เว็บแอป POS สำหรับร้านเล็ก (ร้านกาแฟ/ขนม/ของชำ) ใช้บน **iPad เป็นหลัก** (แนวนอนและแนวตั้ง) ใช้บนมือถือและคอมได้ด้วย

- แคชเชียร์แตะรูปเมนูเพื่อใส่ตะกร้า คิดเงิน ทอนเงิน แล้วบันทึกบิล
- เจ้าของร้านดูยอดขายรายวัน สินค้าขายดี และยอด 7 วัน
- เจ้าของร้านจัดการเมนูได้เอง พร้อมรูป
- ข้อมูลทั้งหมดเก็บใน **Supabase** (Postgres + Auth + Storage) เปิดจากหลายเครื่องแล้วเห็นข้อมูลเดียวกัน

---

## 2. Tech stack

| ส่วน | ใช้ |
|---|---|
| Frontend | Vite + React 18 + TypeScript |
| สไตล์ | Tailwind CSS |
| State/ข้อมูล | @tanstack/react-query + supabase-js v2 |
| Routing | react-router v6 |
| PWA | vite-plugin-pwa (ติดตั้งลงหน้าจอโฮม iPad ได้ เปิดเต็มจอ) |
| Backend | Supabase: Postgres, Auth (email + password), Storage, RPC (plpgsql) |
| Deploy | Vercel หรือ Netlify (static) |

ไม่ต้องมี backend server แยก ใช้ RLS กับ RPC ใน Supabase คุมสิทธิ์และความถูกต้องของข้อมูล

ตัวแปร environment (`.env.local` ห้าม commit):

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

ทำไฟล์ `.env.example` ไว้ด้วย

---

## 3. ผู้ใช้และสิทธิ์

ร้านเดียว (single shop) มี 2 บทบาท:

| บทบาท | ทำได้ |
|---|---|
| `owner` | ทุกอย่าง: ขาย, ดูยอด, ยกเลิกบิล, จัดการสินค้าและรูป, ตั้งค่าร้าน |
| `staff` | ขาย, ดูยอดของวันนี้, ดูบิลของวันนี้ (ยกเลิกบิลไม่ได้, แก้สินค้าไม่ได้) |

- ล็อกอินด้วยอีเมลและรหัสผ่าน (Supabase Auth) ปิดการสมัครเองจากหน้าเว็บ เจ้าของสร้างบัญชีพนักงานใน Supabase Dashboard
- บทบาทเก็บในตาราง `profiles`
- ล็อกอินค้างไว้บน iPad ได้ (persist session)

---

## 4. Database schema (Supabase / Postgres)

สร้างเป็นไฟล์ migration ใน `supabase/migrations/` ใช้ Supabase CLI ได้

```sql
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
  name text not null unique,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ===== products =====
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  price numeric(10,2) not null check (price >= 0),
  category_id uuid references public.categories(id) on delete set null,
  image_path text,               -- path ใน bucket product-images
  is_active boolean not null default true,   -- ซ่อนแทนการลบจริง
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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
```

### 4.1 RPC: บันทึกการขาย (ต้องทำผ่านฟังก์ชันนี้เท่านั้น)

client ส่งมาแค่ product_id กับ qty ส่วนราคา ยอดรวม และเลขบิล **คำนวณที่ฝั่ง server** เพื่อกันข้อมูลถูกแก้จากเครื่องลูกข่าย และให้บันทึกได้ครบทั้งบิลในครั้งเดียว (atomic)

```sql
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
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if jsonb_array_length(p_items) = 0 then raise exception 'empty cart'; end if;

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
  select v_sale.id, p.id, p.name, p.price, (i->>'qty')::int, p.price * (i->>'qty')::int
  from jsonb_array_elements(p_items) i
  join products p on p.id = (i->>'product_id')::uuid and p.is_active;

  return v_sale;
end $$;
```

### 4.2 RPC อื่น

- `void_sale(p_sale_id uuid, p_reason text)`: owner เท่านั้น ตั้ง `status='void'` พร้อม `voided_at` และ `voided_by` ห้ามลบแถวจริง
- `restore_sale(p_sale_id uuid)`: owner เท่านั้น คืนบิลที่ยกเลิกไปแล้ว
- `daily_summary(p_date date)` คืนค่า: `net_total, bill_count, cash_total, transfer_total, avg_per_bill, void_count` (นับเฉพาะ status='paid')
- `top_products(p_date date, p_limit int default 8)` คืนค่า: `name, qty, amount`
- `sales_by_day(p_end date, p_days int default 7)` คืนยอดสุทธิรายวัน วันที่ไม่มียอดให้คืน 0 ด้วย (ใช้ `generate_series`)

### 4.3 Row Level Security (เปิด RLS ทุกตาราง)

| ตาราง | select | insert/update/delete |
|---|---|---|
| profiles | ผู้ใช้ดูของตัวเองได้, owner ดูได้ทุกคน | owner เท่านั้น (ยกเว้น trigger) |
| categories, products, shop_settings | authenticated | owner เท่านั้น (`is_owner()`) |
| sales, sale_items | owner ดูได้ทั้งหมด, staff ดูได้เฉพาะ `business_date` = วันนี้ | **ห้ามเขียนตรง** ให้เขียนผ่าน RPC (security definer) เท่านั้น |
| daily_counters | ไม่ต้องเปิดให้ client | ผ่าน RPC เท่านั้น |

### 4.4 Storage

- bucket `product-images` อ่านได้สาธารณะ (public read)
- policy: เฉพาะ owner ที่ insert/update/delete ได้
- ตั้งชื่อไฟล์ `products/{product_id}/{timestamp}.jpg`
- ฝั่ง client **ย่อรูปก่อนอัปโหลด** ให้ด้านยาวสุดไม่เกิน 600px แปลงเป็น JPEG คุณภาพ 0.82 ด้วย canvas (รองรับรูป HEIC จากกล้อง iPad ผ่าน `<input accept="image/*">` ซึ่ง Safari แปลงให้เอง)
- ตอนเปลี่ยนรูปหรือลบรูป ให้ลบไฟล์เก่าออกจาก Storage ด้วย จะได้ไม่มีไฟล์ค้าง

### 4.5 Seed (`supabase/seed.sql`)

หมวด: เครื่องดื่ม, ของกิน, อื่นๆ
สินค้าตัวอย่าง: กาแฟเย็น 45, ชาไทย 40, น้ำเปล่า 10, โกโก้เย็น 45, ขนมปังปิ้ง 25, ครัวซองต์ 55, เค้กช็อกโกแลต 65, ถุงผ้า 30

---

## 5. หน้าจอ

Layout หลัก: แถบหัวสีเขียว `#00a862` มีชื่อร้าน วันที่ภาษาไทย และแท็บ **ขาย · ยอดขาย · สินค้า** (staff ไม่เห็นแท็บ "สินค้า") มุมขวามีชื่อผู้ใช้กับปุ่มออกจากระบบ

### 5.0 หน้าเข้าสู่ระบบ `/login`
อีเมล รหัสผ่าน ปุ่มเข้าสู่ระบบ ถ้าผิดให้แสดงข้อความภาษาไทย

### 5.1 หน้าขาย `/` (หน้าหลัก)

**ซ้าย: เมนู**
- ช่องค้นหาชื่อสินค้า
- ปุ่มหมวดหมู่แบบ pill เลื่อนแนวนอนได้ มี "ทั้งหมด" เป็นปุ่มแรก
- การ์ดสินค้าแบบตาราง: รูปสัดส่วน 4:3 อยู่ด้านบน ใต้รูปเป็นชื่อกับราคาสีเขียว
  - ถ้าไม่มีรูป ให้แสดงพยัญชนะตัวแรกของชื่อตัวใหญ่บนพื้นสีเขียวอ่อน (ข้ามสระนำ เ แ โ ใ ไ)
  - ถ้าสินค้าอยู่ในตะกร้า ให้มี badge วงกลมเขียวแสดงจำนวนที่มุมขวาบน
  - แตะ 1 ครั้ง = เพิ่ม 1 ชิ้น
- จำนวนคอลัมน์: iPad แนวนอน 4 · iPad แนวตั้ง 3 · มือถือ 2

**ขวา: ตะกร้า** (กว้าง 330–380px)
- รายการ: ชื่อ ราคาต่อชิ้น ปุ่ม − จำนวน + และยอดต่อรายการ (กดลดจนเหลือ 0 = ลบออกจากตะกร้า)
- ปุ่ม "ล้าง" ตะกร้า
- ช่องส่วนลด (บาท) แสดง "ก่อนลด ฿xxx"
- **ยอดชำระ** ตัวใหญ่สีเขียว
- ปุ่มเลือกวิธีจ่าย: เงินสด / โอน-QR
- ถ้าจ่ายเงินสด: ช่อง "รับเงินมา", ปุ่มลัด (พอดี, ธนบัตรถัดไปที่มากกว่ายอด เช่น 20/50/100/500/1000), และ "เงินทอน" ถ้าเงินไม่พอให้ขึ้น "ขาด ฿xx" สีแดงและกดยืนยันไม่ได้
- ปุ่ม **ยืนยันการขาย** ใหญ่ สูงอย่างน้อย 56px
- ระหว่างบันทึกให้ปิดปุ่มไว้ กันกดซ้ำแล้วได้บิลซ้ำ

**หลังบันทึกสำเร็จ:** แสดง modal ใบเสร็จ มีเลขบิล `#0001` เวลา รายการ ส่วนลด ยอดรวม รับเงิน และเงินทอน (ตัวใหญ่สีเขียว) พร้อมปุ่ม "คัดลอกใบเสร็จ" กับ "บิลถัดไป" (ล้างตะกร้า)

**iPad:** ที่ความกว้าง ≥ 700px ให้ทั้งหน้าสูงเท่าจอพอดี (`100dvh`) ฝั่งเมนูเลื่อนแยก รายการในตะกร้าเลื่อนแยก ส่วนยอดเงินกับปุ่มยืนยันอยู่กับที่ตลอด ทั้งหน้าไม่เด้ง (overscroll)
**มือถือ (< 700px):** ตะกร้าไปอยู่ใต้เมนู และมีแถบด้านล่าง "ตะกร้า N ชิ้น · ฿xxx" ที่กดแล้วเลื่อนลงไปที่ตะกร้า

### 5.2 หน้ายอดขาย `/report`
- หัวข้อ "ยอดขายวันนี้" หรือ "ยอดขาย 13 ธ.ค. 2569" และตัวเลือกวันที่ (staff เลือกได้แค่วันนี้)
- แถว KPI: **ยอดขายสุทธิ** (กล่องพื้นเขียว) · จำนวนบิล · เงินสด · โอน/QR · เฉลี่ยต่อบิล
- สองคอลัมน์ (มือถือเหลือคอลัมน์เดียว):
  - สินค้าขายดี 8 อันดับ เป็นแถบแนวนอน (ชื่อ แถบ จำนวนชิ้น)
  - ยอดขาย 7 วันล่าสุด เป็นแถบแนวนอน วันที่เลือกเป็นแถบสีเข้ม
- รายการบิล (ใหม่สุดอยู่บน): เลขบิล รายการสินค้า เวลา วิธีจ่าย ยอด
  - owner: ปุ่ม "ยกเลิกบิล" ต้องกดยืนยันอีกครั้งและใส่เหตุผล (ไม่บังคับ) บิลที่ยกเลิกแล้วเป็นสีจาง ยอดมีขีดฆ่า และมีปุ่ม "คืนบิล"
- ปุ่ม "คัดลอกเป็น CSV" และ "ดาวน์โหลด CSV" (ใส่ BOM `﻿` ไว้หน้าไฟล์ ให้ Excel อ่านภาษาไทยได้)
  - คอลัมน์: บิล, เวลา, สินค้า, จำนวน, ราคา, ส่วนลดบิล, ยอดบิล, ชำระ, สถานะ

### 5.3 หน้าสินค้า `/products` (owner)
- ฟอร์มด้านบน: ช่องรูป (แตะเพื่อเลือก/ถ่ายรูป หรือลากไฟล์มาวางบนคอม มีตัวอย่างรูป และปุ่ม "ลบรูป"), ชื่อ, ราคา, หมวดหมู่ (เลือกจากที่มี หรือพิมพ์หมวดใหม่), ปุ่ม "เพิ่ม" (ถ้าอยู่ในโหมดแก้ไขจะเป็น "บันทึก" กับ "ยกเลิก")
- รายการสินค้าเรียงตามหมวดแล้วตามชื่อ: รูปย่อ 64×48, ชื่อ, หมวด, ราคา, ปุ่มแก้ไข, ปุ่มซ่อน/ลบ (กดสองครั้งเพื่อยืนยัน)
  - "ลบ" = ตั้ง `is_active=false` (บิลเก่ายังอ้างอิงได้) มีตัวกรอง "แสดงสินค้าที่ซ่อน" และปุ่มกู้คืน
- จัดการหมวดหมู่: เปลี่ยนชื่อ, ลบ (สินค้าในหมวดนั้นจะไม่มีหมวด), ลากเรียงลำดับ (เฟส 2 ก็ได้)

### 5.4 หน้าตั้งค่า `/settings` (owner)
ชื่อร้าน และข้อความท้ายใบเสร็จ (ใช้ในใบเสร็จที่คัดลอก)

---

## 6. ดีไซน์

- ฟอนต์: **IBM Plex Sans Thai** (ข้อความ) + **Space Grotesk** (ตัวเลขทั้งหมด ใช้ `tabular-nums`)
- สี: พื้นขาว, ตัวอักษร `#0b0b10`, เขียวหลัก `#00a862`, เขียวเข้ม `#008a50`, เขียวอ่อน `#eafaf2`, เส้น `#e3e8e5`, แดง `#d23a2a`
- รองรับ dark mode (`prefers-color-scheme`): พื้น `#07130d`, ตัวอักษร `#eef6f1`, เขียวอ่อนเปลี่ยนเป็น `#0e2419`
- มุมโค้ง 12–20px · ปุ่มสูงอย่างน้อย 44px · ช่องกรอก font-size 16px (กัน iOS ซูมเอง)
- `touch-action: manipulation` กับ `-webkit-tap-highlight-color: transparent` ที่ปุ่ม กัน double-tap zoom และไฮไลต์สีเทา
- จัดรูปแบบเงินด้วย `฿` + `toLocaleString('th-TH')` · วันที่ใช้ `th-TH` (พ.ศ.)
- ห้ามใช้ emoji เป็นไอคอน

---

## 7. ข้อกำหนดอื่น

- **ความถูกต้องของเงิน:** คำนวณยอดที่ RPC เป็นหลัก ฝั่ง client คำนวณแค่ไว้แสดงผล
- **ออฟไลน์ / เน็ตหลุด:** ถ้าบันทึกบิลไม่สำเร็จ ให้แสดงแถบแดง "บันทึกไม่สำเร็จ ลองอีกครั้ง" และเก็บตะกร้าไว้ ห้ามล้าง (คิวบิลออฟไลน์อยู่ในเฟส 2)
- **Realtime:** subscribe ตาราง `products` กับ `sales` ผ่าน Supabase Realtime เครื่องอื่นเพิ่มเมนูหรือขายแล้ว หน้าจอจะอัปเดตเอง
- **ความปลอดภัย:** ใช้แค่ anon key ฝั่ง client ห้ามใส่ service role key ในโค้ดฝั่งหน้าเว็บ ข้อความทุกอย่างจาก DB ให้ render เป็น text (React ทำให้อยู่แล้ว ห้ามใช้ `dangerouslySetInnerHTML`)
- **PWA:** มี manifest ชื่อ "POS หน้าร้าน", ไอคอน 192/512, `display: standalone`, `theme_color #00a862`

---

## 8. โครงสร้างโปรเจกต์ (แนะนำ)

```
src/
  lib/supabase.ts        -- client
  lib/money.ts           -- fmt, คำนวณยอดแสดงผล
  lib/image.ts           -- ย่อรูปด้วย canvas
  lib/date.ts            -- businessDate (Asia/Bangkok), รูปแบบวันที่ไทย
  hooks/                 -- useProducts, useCategories, useCreateSale, useDailySummary, ...
  pages/Login.tsx  Sell.tsx  Report.tsx  Products.tsx  Settings.tsx
  components/ProductCard.tsx  Cart.tsx  CashPanel.tsx  ReceiptModal.tsx  KpiRow.tsx  BarList.tsx  ...
supabase/
  migrations/0001_init.sql
  seed.sql
```

---

## 9. ขั้นตอนการทำงาน (ทำตามลำดับ และเช็กผลทุกขั้น)

1. scaffold โปรเจกต์ Vite + React + TS + Tailwind + ไลบรารีตามข้อ 2
2. เขียน migration (ข้อ 4 ทั้งหมด: ตาราง, RPC, RLS, Storage bucket และ policy) กับ seed
3. ทำ `lib/` และ hooks
4. หน้า Login และ guard ตามบทบาท
5. หน้าขาย พร้อม modal ใบเสร็จ
6. หน้ายอดขาย
7. หน้าสินค้า พร้อมอัปโหลดรูป
8. หน้าตั้งค่า, PWA, Realtime
9. เขียน `README.md` (ภาษาไทย): วิธีสร้างโปรเจกต์ Supabase, รัน migration, สร้างบัญชี owner คนแรก (ตั้ง `role='owner'` ใน profiles), ตั้งค่า env, deploy และติดตั้งลง iPad ("เพิ่มไปยังหน้าจอโฮม")

### เกณฑ์ว่าเสร็จ (ต้องผ่านทุกข้อ)

- [ ] ขาย 3 บิลติดกัน ได้เลขบิล #0001, #0002, #0003 ของวันนี้ ยอดใน "ยอดขาย" ตรงกับผลรวมบิล
- [ ] เงินสดไม่พอ → กดยืนยันไม่ได้ · ฝั่ง RPC ก็ปฏิเสธด้วย (ทดสอบด้วยการเรียก RPC ตรง)
- [ ] แก้ราคาสินค้าแล้ว บิลเก่ายังแสดงราคาเดิม
- [ ] staff แก้สินค้าไม่ได้ ยกเลิกบิลไม่ได้ และดูยอดย้อนหลังไม่ได้ (ทดสอบผ่าน RLS ไม่ใช่แค่ซ่อนปุ่ม)
- [ ] ยกเลิกบิลแล้วยอดสุทธิลดลง และคืนบิลแล้วยอดกลับมา
- [ ] อัปโหลดรูปจาก iPad ได้ ไฟล์ใน Storage ไม่เกิน ~150KB · เปลี่ยนรูปแล้วไฟล์เก่าถูกลบ
- [ ] จอ iPad แนวนอน (1180×820) และแนวตั้ง (820×1180): ปุ่มยืนยันการขายเห็นตลอดโดยไม่ต้องเลื่อน
- [ ] ขายข้ามเที่ยงคืนตามเวลาไทย เลขบิลเริ่ม #0001 ใหม่
- [ ] `npm run build` ผ่าน ไม่มี TypeScript error

---

## 10. เฟส 2 (ยังไม่ต้องทำ ถ้าไม่ได้สั่งเพิ่ม)

- แป้นตัวเลขบนจอสำหรับช่อง "รับเงินมา" (ไม่ให้แป้นพิมพ์ iPad เด้งขึ้นมา)
- QR พร้อมเพย์ตามยอดบิล (ใช้ `promptpay_id` ใน shop_settings สร้าง payload ตามมาตรฐาน EMVCo)
- สต็อก: คอลัมน์ `stock_qty` ใน products ตัดสต็อกใน `create_sale` และแจ้งเตือนเมื่อใกล้หมด
- ตัวเลือกเมนู (หวาน, ร้อน/เย็น, ท็อปปิ้ง +฿) ใช้ตาราง `product_options` และ `sale_item_options`
- ปิดยอดสิ้นวัน: นับเงินในลิ้นชักเทียบกับยอดเงินสดในระบบ เก็บผลต่าง
- คิวบิลออฟไลน์ (IndexedDB) แล้วส่งขึ้น Supabase เมื่อเน็ตกลับมา
- พิมพ์ใบเสร็จผ่านเครื่องพิมพ์สลิป (ESC/POS)
