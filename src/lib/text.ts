/** พยัญชนะตัวแรกของชื่อ (ข้ามสระนำ เ แ โ ใ ไ) ใช้แทนรูปเมื่อไม่มีรูป */
export function initialOf(name: string): string {
  const chars = [...name.trim().replace(/^[เแโใไ]+/, '')]
  return (chars[0] || '?').toUpperCase()
}

/** แปลงข้อความ error จาก Supabase เป็นภาษาไทย */
export function thaiError(err: unknown): string {
  const msg = String((err as { message?: string })?.message ?? err ?? '')
  if (/insufficient cash/i.test(msg)) return 'รับเงินมาไม่พอกับยอดชำระ'
  if (/empty cart/i.test(msg)) return 'ตะกร้าว่าง'
  if (/product not available/i.test(msg)) return 'มีสินค้าในตะกร้าที่ถูกซ่อนหรือลบไปแล้ว'
  if (/permission denied|row-level security/i.test(msg)) return 'ฐานข้อมูลไม่อนุญาต — รัน migration 0002_single_user.sql แล้วหรือยัง'
  if (/duplicate key/i.test(msg)) return 'มีชื่อนี้อยู่แล้ว'
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'เชื่อมต่ออินเทอร์เน็ตไม่ได้'
  return msg || 'เกิดข้อผิดพลาด'
}
