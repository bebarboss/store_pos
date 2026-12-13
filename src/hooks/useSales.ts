import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { CartLine, DailySummary, DayTotal, PayMethod, Sale, SaleItem, SaleWithItems, TopProduct } from '../lib/types'

const num = (v: unknown) => Number(v) || 0

function normSale<T extends Sale>(s: T): T {
  return {
    ...s,
    subtotal: num(s.subtotal),
    discount: num(s.discount),
    total: num(s.total),
    received: num(s.received),
    change: num(s.change),
  }
}
function normItem(i: SaleItem): SaleItem {
  return { ...i, unit_price: num(i.unit_price), line_total: num(i.line_total), qty: num(i.qty) }
}

export interface CreateSaleInput {
  lines: CartLine[]
  discount: number
  payMethod: PayMethod
  received: number | null
}

/** บันทึกบิลผ่าน RPC create_sale เท่านั้น แล้วดึงรายการที่ server บันทึกจริงมาแสดงในใบเสร็จ */
export function useCreateSale() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreateSaleInput): Promise<SaleWithItems> => {
      const { data, error } = await supabase.rpc('create_sale', {
        p_items: input.lines.map((l) => ({ product_id: l.productId, qty: l.qty })),
        p_discount: input.discount,
        p_pay_method: input.payMethod,
        p_received: input.payMethod === 'cash' ? input.received : null,
      })
      if (error) throw error
      const sale = normSale(data as Sale)
      const items = await supabase.from('sale_items').select('*').eq('sale_id', sale.id).order('id')
      return { ...sale, sale_items: ((items.data as SaleItem[] | null) ?? []).map(normItem) }
    },
    onSuccess: (sale) => {
      qc.invalidateQueries({ queryKey: ['report', sale.business_date] })
      qc.invalidateQueries({ queryKey: ['week'] })
    },
  })
}

export function useDailySummary(date: string) {
  return useQuery({
    queryKey: ['report', date, 'summary'],
    queryFn: async (): Promise<DailySummary> => {
      const { data, error } = await supabase.rpc('daily_summary', { p_date: date })
      if (error) throw error
      const r = ((data as DailySummary[]) ?? [])[0]
      return {
        net_total: num(r?.net_total),
        bill_count: num(r?.bill_count),
        cash_total: num(r?.cash_total),
        transfer_total: num(r?.transfer_total),
        avg_per_bill: num(r?.avg_per_bill),
        void_count: num(r?.void_count),
      }
    },
  })
}

export function useTopProducts(date: string, limit = 8) {
  return useQuery({
    queryKey: ['report', date, 'top', limit],
    queryFn: async (): Promise<TopProduct[]> => {
      const { data, error } = await supabase.rpc('top_products', { p_date: date, p_limit: limit })
      if (error) throw error
      return ((data as TopProduct[]) ?? []).map((t) => ({ name: t.name, qty: num(t.qty), amount: num(t.amount) }))
    },
  })
}

export function useSalesByDay(end: string, days = 7, enabled = true) {
  return useQuery({
    queryKey: ['week', end, days],
    enabled,
    queryFn: async (): Promise<DayTotal[]> => {
      const { data, error } = await supabase.rpc('sales_by_day', { p_end: end, p_days: days })
      if (error) throw error
      return ((data as DayTotal[]) ?? []).map((d) => ({ day: d.day, net_total: num(d.net_total) }))
    },
  })
}

export function useBills(date: string) {
  return useQuery({
    queryKey: ['report', date, 'bills'],
    queryFn: async (): Promise<SaleWithItems[]> => {
      const { data, error } = await supabase
        .from('sales')
        .select('*, sale_items(*)')
        .eq('business_date', date)
        .order('bill_no', { ascending: false })
      if (error) throw error
      return (data as SaleWithItems[]).map((s) => ({
        ...normSale(s),
        sale_items: [...(s.sale_items ?? [])].sort((a, b) => a.id - b.id).map(normItem),
      }))
    },
  })
}

export function useVoidSale() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { error } = await supabase.rpc('void_sale', { p_sale_id: id, p_reason: reason })
      if (error) throw error
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['report'] })
      qc.invalidateQueries({ queryKey: ['week'] })
    },
  })
}

export function useRestoreSale() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('restore_sale', { p_sale_id: id })
      if (error) throw error
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['report'] })
      qc.invalidateQueries({ queryKey: ['week'] })
    },
  })
}
