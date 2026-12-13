// ตรวจว่า schema ใน Supabase ครบตาม migration (อ่านอย่างเดียว)
import { readFileSync } from 'node:fs'
import pg from 'pg'
const env = Object.fromEntries(readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split(/\r?\n/)
  .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()]))
const c = new pg.Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
const q = async (s) => (await c.query(s)).rows
const tables = (await q(`select tablename t, rowsecurity rls from pg_tables where schemaname='public' order by 1`))
const fns = (await q(`select proname from pg_proc where pronamespace='public'::regnamespace order by 1`)).map((r) => r.proname)
const pol = (await q(`select tablename||'.'||policyname p from pg_policies where schemaname in ('public','storage') order by 1`)).map((r) => r.p)
const bucket = await q(`select id, public from storage.buckets where id='product-images'`)
const rt = (await q(`select tablename from pg_publication_tables where pubname='supabase_realtime' and schemaname='public'`)).map((r) => r.tablename)
const anonExec = (await q(`select has_function_privilege('anon','public.create_sale(jsonb,numeric,text,numeric)','execute') ok`))[0].ok
const nullable = (await q(`select is_nullable from information_schema.columns where table_schema='public' and table_name='sales' and column_name='cashier_id'`))[0]?.is_nullable
const settings = await q(`select shop_name from public.shop_settings`)
console.log(JSON.stringify({ tables, fns, policies: pol, bucket, realtime: rt, anonCanSell: anonExec, cashierNullable: nullable, settings }, null, 1))
await c.end()
