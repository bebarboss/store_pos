-- ข้อมูลตัวอย่าง (รันหลัง migration)
insert into public.categories (name, sort_order) values
  ('เครื่องดื่ม', 1),
  ('ของกิน', 2),
  ('อื่นๆ', 3)
on conflict (name) do nothing;

insert into public.products (name, price, category_id, sort_order)
select v.name, v.price, c.id, v.sort_order
from (values
  ('กาแฟเย็น',       45, 'เครื่องดื่ม', 1),
  ('ชาไทย',          40, 'เครื่องดื่ม', 2),
  ('น้ำเปล่า',        10, 'เครื่องดื่ม', 3),
  ('โกโก้เย็น',       45, 'เครื่องดื่ม', 4),
  ('ขนมปังปิ้ง',      25, 'ของกิน',     1),
  ('ครัวซองต์',       55, 'ของกิน',     2),
  ('เค้กช็อกโกแลต',   65, 'ของกิน',     3),
  ('ถุงผ้า',          30, 'อื่นๆ',      1)
) as v(name, price, cat, sort_order)
join public.categories c on c.name = v.cat
where not exists (select 1 from public.products p where p.name = v.name);
