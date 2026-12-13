// รัน migration (supabase/migrations/*.sql ตามลำดับชื่อ) แล้วตามด้วย seed.sql
// ใช้: npm run db:push            (ครั้งแรก: รัน migration ที่ยังไม่เคยรัน + seed)
//      npm run db:push -- --no-seed
//      npm run db:push -- --check (แค่ทดสอบการเชื่อมต่อและดูสถานะ)
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const envFile = join(root, '.env.local')
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}
const url = process.env.SUPABASE_DB_URL
if (!url) {
  console.error('ยังไม่ได้ใส่ SUPABASE_DB_URL ใน .env.local')
  process.exit(1)
}
if (url.includes('[YOUR-PASSWORD]')) {
  console.error('SUPABASE_DB_URL ยังมี [YOUR-PASSWORD] อยู่ ให้แทนด้วยรหัสผ่านฐานข้อมูลจริง')
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })

// ใช้ตรวจว่า migration ถูกรันด้วยมือไปแล้วหรือยัง (กรณีเคยวางใน SQL Editor)
const alreadyApplied = {
  '0001_init.sql': `select to_regclass('public.sales') is not null as ok`,
  '0002_single_user.sql': `select exists (select 1 from pg_policies where schemaname='public' and tablename='products' and policyname='products_all') as ok`,
}

try {
  await client.connect()
} catch (e) {
  console.error('เชื่อมต่อฐานข้อมูลไม่ได้:', e.message)
  if (/password authentication/i.test(e.message)) console.error('→ รหัสผ่านผิด (รีเซ็ตได้ที่ Project Settings > Database)')
  if (/ENOTFOUND|EAI_AGAIN/i.test(e.message)) console.error('→ host ผิด หรือใช้ Direct connection (IPv6) ลองใช้ "Session pooler" แทน')
  process.exit(1)
}

const host = new URL(url).host.replace(/:.*/, '')
console.log('เชื่อมต่อแล้ว:', host)
await client.query(`create schema if not exists pos_meta;
  create table if not exists pos_meta.migrations (name text primary key, applied_at timestamptz not null default now());
  revoke all on schema pos_meta from public;`)

const dir = join(root, 'supabase', 'migrations')
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
const done = new Set((await client.query('select name from pos_meta.migrations')).rows.map((r) => r.name))

for (const f of files) {
  if (done.has(f)) { console.log('  ✓', f, '(รันแล้ว)'); continue }
  if (alreadyApplied[f] && (await client.query(alreadyApplied[f])).rows[0].ok) {
    if (!args.has('--check')) await client.query('insert into pos_meta.migrations (name) values ($1)', [f])
    console.log('  ✓', f, '(พบว่าเคยรันด้วยมือแล้ว)')
    continue
  }
  if (args.has('--check')) { console.log('  ·', f, '(ยังไม่ได้รัน)'); continue }
  process.stdout.write('  → ' + f + ' … ')
  try {
    await client.query('begin')
    await client.query(readFileSync(join(dir, f), 'utf8'))
    await client.query('insert into pos_meta.migrations (name) values ($1)', [f])
    await client.query('commit')
    console.log('สำเร็จ')
  } catch (e) {
    await client.query('rollback').catch(() => {})
    console.log('ล้มเหลว')
    console.error('\n' + e.message + (e.where ? '\n' + e.where : ''))
    console.error('ไม่มีอะไรถูกเปลี่ยนจากไฟล์นี้ (rollback แล้ว)')
    await client.end()
    process.exit(1)
  }
}

if (!args.has('--check') && !args.has('--no-seed')) {
  await client.query(readFileSync(join(root, 'supabase', 'seed.sql'), 'utf8'))
  console.log('  → seed.sql สำเร็จ (รันซ้ำได้ ไม่สร้างของซ้ำ)')
}

const { rows } = await client.query(`select
  (select count(*) from public.products)::int as products,
  (select count(*) from public.categories)::int as categories,
  (select count(*) from public.sales)::int as sales`)
  .catch(() => ({ rows: [null] }))
if (rows[0]) console.log(`สถานะ: สินค้า ${rows[0].products} · หมวด ${rows[0].categories} · บิล ${rows[0].sales}`)
await client.end()
