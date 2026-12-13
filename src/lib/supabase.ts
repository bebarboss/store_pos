import { createClient } from '@supabase/supabase-js'

// ตัด path ที่ติดมา เช่น https://xxx.supabase.co/rest/v1/ (คัดลอกจากหน้า Data API) ให้เหลือแค่ origin
const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const url = rawUrl ? rawUrl.replace(/^(https?:\/\/[^/]+).*$/, '$1') : undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && anon)

// โหมดใช้คนเดียว ไม่มีล็อกอิน: เรียกด้วย anon key (ห้ามใช้ service_role key)
// บิลยังต้องเขียนผ่าน RPC เท่านั้น ดู supabase/migrations/0002_single_user.sql
export const supabase = createClient(url || 'http://localhost:54321', anon || 'missing-anon-key', {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})

export const IMAGE_BUCKET = 'product-images'

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null
  return supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl
}
