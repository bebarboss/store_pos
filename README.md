# POS หน้าร้าน (iPad) + Supabase

เว็บแอปขายหน้าร้านสำหรับร้านเล็ก ใช้บน iPad เป็นหลัก (ใช้บนมือถือ/คอมได้) ข้อมูลเก็บใน Supabase เปิดหลายเครื่องเห็นข้อมูลเดียวกัน

- Vite + React 18 + TypeScript + Tailwind CSS
- @tanstack/react-query + supabase-js v2 + react-router v6
- PWA (ติดตั้งลงหน้าจอโฮม iPad ได้)
- **โหมดใช้คนเดียว: ไม่มีหน้าล็อกอิน**

> **ข้อควรรู้เรื่องความปลอดภัย:** ไม่มีการล็อกอิน ใครที่รู้ URL ของเว็บจะดูยอดขาย แก้สินค้า และยกเลิกบิลได้เหมือนเจ้าของ
> (anon key อยู่ในไฟล์ JavaScript ของเว็บเสมอ) อย่าแชร์ลิงก์ให้คนอื่น
> สิ่งที่ยังกันไว้: บิลเขียนผ่าน RPC เท่านั้น ราคาและยอดคำนวณที่ server, แก้/ลบบิลตรงๆ ไม่ได้ (ยกเลิกได้แต่ไม่หายจริง)

## 1. สร้างโปรเจกต์ Supabase

1. เข้า <https://supabase.com/dashboard> → **New project** ตั้งชื่อ เลือก Region **Southeast Asia (Singapore)** ตั้งรหัสผ่านฐานข้อมูลแล้วเก็บไว้
2. (แนะนำ) ปิดการสมัครสมาชิก: **Authentication → Sign In / Providers → Email** ปิด **Allow new users to sign up** (แอปไม่ใช้ระบบสมาชิก)

## 2. รัน migration และข้อมูลตัวอย่าง

เลือกวิธีใดวิธีหนึ่ง

**วิธี A — SQL Editor (ง่ายสุด)**

1. Dashboard → **SQL Editor** → New query
2. วางเนื้อหาไฟล์ `supabase/migrations/0001_init.sql` ทั้งไฟล์ → **Run**
3. วาง `supabase/migrations/0002_single_user.sql` → **Run** (เปิดโหมดไม่ต้องล็อกอิน ต้องรัน **หลัง** 0001 เสมอ)
4. (ไม่บังคับ) วาง `supabase/seed.sql` → **Run** จะได้หมวด เครื่องดื่ม/ของกิน/อื่นๆ และสินค้าตัวอย่าง 8 รายการ

**วิธี B — Supabase CLI**

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push            # รัน migration 0001 และ 0002 ตามลำดับ
# seed: เปิด supabase/seed.sql ใน SQL Editor แล้ว Run
```

migration จะสร้างให้ครบ: ตาราง, RPC (`create_sale`, `void_sale`, `restore_sale`, `daily_summary`, `top_products`, `sales_by_day`), RLS ทุกตาราง, Realtime ของ `products`/`categories`/`sales` และ Storage bucket `product-images` พร้อม policy

0002 เปิดสิทธิ์ให้เว็บที่ไม่ได้ล็อกอิน (role `anon`) จัดการสินค้า หมวด ตั้งค่า รูป และเรียก RPC ได้ ส่วนตาราง `profiles` และระบบบทบาทใน 0001 ยังอยู่แต่ไม่ได้ใช้ (เผื่อเปิดระบบล็อกอินภายหลัง)

## 3. ตั้งค่า env และรันบนเครื่อง

```bash
cp .env.example .env.local
```

ใส่ค่าจาก Dashboard → **Project Settings → API**

```
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
```

> ใช้ **anon key** เท่านั้น ห้ามใส่ `service_role` key ในโปรเจกต์นี้ และห้าม commit `.env.local`

```bash
npm install
npm run dev        # เปิด http://localhost:5173 (iPad ในวง Wi-Fi เดียวกันเปิดผ่าน IP เครื่องได้)
npm run build      # ตรวจ TypeScript + build ไปที่ dist/
```

## 4. Deploy

**Vercel**
1. push โค้ดขึ้น GitHub → Vercel → **Add New Project** → เลือก repo (Framework: Vite)
2. **Environment Variables** ใส่ `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY`
3. ไฟล์ `vercel.json` ในโปรเจกต์ตั้ง rewrite ให้ทุก path กลับไปที่ `index.html` แล้ว (ให้รีเฟรชหน้า `/report` ได้)

**Netlify**
1. **Add new site → Import from Git** · Build command `npm run build` · Publish directory `dist`
2. ใส่ env 2 ตัวเดียวกัน
3. ไฟล์ `public/_redirects` ตั้ง SPA fallback ไว้แล้ว

## 5. ติดตั้งลง iPad

1. เปิดเว็บที่ deploy แล้วด้วย **Safari** บน iPad
2. แตะปุ่ม **แชร์** (สี่เหลี่ยมมีลูกศรขึ้น) → **เพิ่มไปยังหน้าจอโฮม** → **เพิ่ม**
3. เปิดจากไอคอน "POS หน้าร้าน" จะเปิดเต็มจอเหมือนแอป ใช้งานได้ทันที
4. แนะนำ: **ตั้งค่า → จอภาพและความสว่าง → ล็อกอัตโนมัติ** ตั้งเป็น "ไม่ใช้" ระหว่างเปิดร้าน

## ใช้งาน

- **ขาย** แตะรูปเมนูเพื่อเพิ่มลงตะกร้า ใส่ส่วนลด เลือกเงินสด/โอน ใส่รับเงิน (หรือกดปุ่มลัด) แล้วกด **ยืนยันการขาย** ราคา ยอดรวม และเลขบิลคำนวณที่เซิร์ฟเวอร์ เลขบิลเริ่ม `#0001` ใหม่ทุกวันตามเวลาไทย
- ถ้าเน็ตหลุดตอนบันทึก จะขึ้นแถบแดง "บันทึกไม่สำเร็จ ลองอีกครั้ง" และตะกร้ายังอยู่
- **ยอดขาย** KPI, สินค้าขายดี, ยอด 7 วัน (เลือกวันย้อนหลังได้), รายการบิล, ยกเลิก/คืนบิล, คัดลอก/ดาวน์โหลด CSV (เปิดใน Excel ภาษาไทยไม่เพี้ยน)
- **สินค้า** เพิ่ม/แก้ไข/ซ่อนสินค้า อัปโหลดรูป (ย่อเหลือด้านยาว 600px JPEG ก่อนอัปโหลด) จัดการหมวดหมู่
- **ตั้งค่า** (ไอคอนเฟืองมุมขวาบน) ชื่อร้านและข้อความท้ายใบเสร็จ

## โครงสร้าง

```
src/
  lib/        supabase.ts money.ts date.ts image.ts csv.ts text.ts types.ts
  hooks/      useCatalog useSales useRealtime useToday
  pages/      Sell Report Products Settings
  components/ Layout ProductCard Cart CashPanel ReceiptModal KpiRow BarList ProductForm CategoryManager Icons
supabase/
  migrations/0001_init.sql
  migrations/0002_single_user.sql
  seed.sql
```
