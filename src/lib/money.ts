// ฝั่ง client คำนวณไว้ "แสดงผล" เท่านั้น ยอดจริงคำนวณใน RPC create_sale

export const round2 = (n: number) => Math.round(n * 100) / 100

export function fmt(n: number | string | null | undefined): string {
  const v = round2(Number(n) || 0)
  return '฿' + v.toLocaleString('th-TH', { maximumFractionDigits: 2 })
}

/** อ่านช่องกรอกเงิน: ว่าง/ติดลบ/ไม่ใช่ตัวเลข = 0 */
export function parseMoney(s: string): number {
  const v = Number(String(s).replace(/,/g, ''))
  return Number.isFinite(v) && v > 0 ? round2(v) : 0
}

export interface Totals {
  subtotal: number
  discount: number
  total: number
}

/** ตรงกับสูตรใน create_sale: ส่วนลดถูกบีบให้อยู่ระหว่าง 0 ถึงยอดก่อนลด */
export function cartTotals(lines: { price: number; qty: number }[], discountInput: number): Totals {
  const subtotal = round2(lines.reduce((s, l) => s + l.price * l.qty, 0))
  const discount = round2(Math.min(Math.max(discountInput, 0), subtotal))
  return { subtotal, discount, total: round2(subtotal - discount) }
}

const NOTES = [20, 50, 100, 500, 1000]

/** ปุ่มลัดรับเงิน: "พอดี" + ธนบัตรถัดไปที่มากกว่ายอด (ปัดขึ้นตามชนิดธนบัตร) */
export function quickCash(total: number, max = 4): number[] {
  if (total <= 0) return []
  const set = new Set<number>()
  for (const d of NOTES) {
    const v = Math.ceil(total / d) * d
    if (v > total) set.add(v)
  }
  return [...set].sort((a, b) => a - b).slice(0, max)
}
