import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IMAGE_BUCKET, supabase } from '../lib/supabase'
import type { Category, Product, ShopSettings } from '../lib/types'

const num = (v: unknown) => Number(v) || 0

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async (): Promise<Category[]> => {
      const { data, error } = await supabase.from('categories').select('id, name, sort_order').order('sort_order').order('name')
      if (error) throw error
      return data as Category[]
    },
  })
}

export function useProducts() {
  return useQuery({
    queryKey: ['products'],
    queryFn: async (): Promise<Product[]> => {
      const { data, error } = await supabase
        .from('products')
        .select('id, name, price, category_id, image_path, is_active, sort_order')
        .order('sort_order')
        .order('name')
      if (error) throw error
      return (data as Product[]).map((p) => ({ ...p, price: num(p.price) }))
    },
  })
}

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async (): Promise<ShopSettings> => {
      const { data, error } = await supabase.from('shop_settings').select('*').eq('id', 1).maybeSingle()
      if (error) throw error
      return (data as ShopSettings | null) ?? { id: 1, shop_name: 'ร้านของฉัน', promptpay_id: null, receipt_footer: '' }
    },
    staleTime: 5 * 60_000,
  })
}

export function useSaveSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (s: Pick<ShopSettings, 'shop_name' | 'receipt_footer'>) => {
      const { error } = await supabase.from('shop_settings').update(s).eq('id', 1)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  })
}

/** หาหมวดตามชื่อ ถ้าไม่มีให้สร้างใหม่ คืน id (ชื่อว่าง = ไม่มีหมวด) */
async function ensureCategory(name: string, existing: Category[]): Promise<string | null> {
  const n = name.trim()
  if (!n) return null
  const hit = existing.find((c) => c.name === n)
  if (hit) return hit.id
  const sort = existing.reduce((m, c) => Math.max(m, c.sort_order), 0) + 1
  const { data, error } = await supabase.from('categories').insert({ name: n, sort_order: sort }).select('id').single()
  if (error) {
    // เครื่องอื่นเพิ่งสร้างชื่อเดียวกัน
    const { data: again } = await supabase.from('categories').select('id').eq('name', n).maybeSingle()
    if (again) return (again as { id: string }).id
    throw error
  }
  return (data as { id: string }).id
}

async function removeFile(path: string | null | undefined) {
  if (!path) return
  await supabase.storage.from(IMAGE_BUCKET).remove([path])
}

export interface ProductInput {
  id?: string // ไม่มี = เพิ่มใหม่
  name: string
  price: number
  categoryName: string
  /** undefined = ไม่เปลี่ยนรูป, null = ลบรูป, Blob = รูปใหม่ (ย่อแล้ว) */
  image: Blob | null | undefined
  oldImagePath: string | null
}

export function useSaveProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: ProductInput) => {
      const cats = qc.getQueryData<Category[]>(['categories']) ?? []
      const category_id = await ensureCategory(input.categoryName, cats)
      const id = input.id ?? crypto.randomUUID()
      const row = { name: input.name.trim(), price: input.price, category_id }

      if (input.id) {
        const { error } = await supabase.from('products').update(row).eq('id', id)
        if (error) throw error
      } else {
        const { error } = await supabase.from('products').insert({ id, ...row })
        if (error) throw error
      }

      if (input.image instanceof Blob) {
        const path = `products/${id}/${Date.now()}.jpg`
        const up = await supabase.storage
          .from(IMAGE_BUCKET)
          .upload(path, input.image, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false })
        if (up.error) throw new Error('อัปโหลดรูปไม่สำเร็จ: ' + up.error.message)
        const { error } = await supabase.from('products').update({ image_path: path }).eq('id', id)
        if (error) {
          await removeFile(path)
          throw error
        }
        // ลบไฟล์เก่าทิ้ง จะได้ไม่มีไฟล์ค้างใน Storage
        if (input.oldImagePath && input.oldImagePath !== path) await removeFile(input.oldImagePath)
      } else if (input.image === null && input.oldImagePath) {
        const { error } = await supabase.from('products').update({ image_path: null }).eq('id', id)
        if (error) throw error
        await removeFile(input.oldImagePath)
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['products'] })
      qc.invalidateQueries({ queryKey: ['categories'] })
    },
  })
}

export function useSetProductActive() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from('products').update({ is_active: active }).eq('id', id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['products'] }),
  })
}

export function useRenameCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase.from('categories').update({ name: name.trim() }).eq('id', id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  })
}

export function useDeleteCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      // สินค้าในหมวดนี้จะถูกตั้ง category_id = null (on delete set null)
      const { error } = await supabase.from('categories').delete().eq('id', id)
      if (error) throw error
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['categories'] })
      qc.invalidateQueries({ queryKey: ['products'] })
    },
  })
}
