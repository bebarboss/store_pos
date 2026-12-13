import { billNo, thDateTime } from './date'
import type { SaleWithItems } from './types'

const HEAD = ['บิล', 'เวลา', 'สินค้า', 'จำนวน', 'ราคา', 'ส่วนลดบิล', 'ยอดบิล', 'ชำระ', 'สถานะ']

export function billsToCsv(bills: SaleWithItems[]): string {
  const rows: (string | number)[][] = [HEAD]
  const asc = [...bills].sort((a, b) => a.bill_no - b.bill_no)
  for (const s of asc) {
    s.sale_items.forEach((x, i) => {
      rows.push([
        billNo(s.bill_no),
        thDateTime(s.created_at),
        x.name,
        x.qty,
        x.unit_price,
        i ? '' : s.discount,
        i ? '' : s.total,
        s.pay_method === 'cash' ? 'เงินสด' : 'โอน/QR',
        s.status === 'void' ? 'ยกเลิก' : 'ปกติ',
      ])
    })
  }
  return rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n')
}

/** ใส่ BOM ไว้หน้าไฟล์ ให้ Excel อ่านภาษาไทยได้ */
export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
