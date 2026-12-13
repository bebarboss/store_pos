export type PayMethod = 'cash' | 'transfer'

export interface Category {
  id: string
  name: string
  sort_order: number
}

export interface Product {
  id: string
  name: string
  price: number
  category_id: string | null
  image_path: string | null
  is_active: boolean
  sort_order: number
}

export interface SaleItem {
  id: number
  sale_id: string
  product_id: string | null
  name: string
  unit_price: number
  qty: number
  line_total: number
}

export interface Sale {
  id: string
  business_date: string
  bill_no: number
  subtotal: number
  discount: number
  total: number
  pay_method: PayMethod
  received: number
  change: number
  status: 'paid' | 'void'
  void_reason: string | null
  voided_at: string | null
  cashier_id: string | null
  created_at: string
}

export interface SaleWithItems extends Sale {
  sale_items: SaleItem[]
}

export interface ShopSettings {
  id: number
  shop_name: string
  promptpay_id: string | null
  receipt_footer: string | null
}

export interface DailySummary {
  net_total: number
  bill_count: number
  cash_total: number
  transfer_total: number
  avg_per_bill: number
  void_count: number
}

export interface TopProduct {
  name: string
  qty: number
  amount: number
}

export interface DayTotal {
  day: string
  net_total: number
}

export interface CartLine {
  productId: string
  qty: number
}
