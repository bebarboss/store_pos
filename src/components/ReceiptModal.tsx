import { useEffect, useRef, useState } from 'react'
import { billNo, thDateTime, thTime } from '../lib/date'
import { fmt } from '../lib/money'
import type { SaleWithItems, ShopSettings } from '../lib/types'
import { IconCheck } from './Icons'

export function receiptText(s: SaleWithItems, shop?: ShopSettings): string {
  return [
    shop?.shop_name || '',
    'ใบเสร็จ ' + billNo(s.bill_no),
    thDateTime(s.created_at),
    '-----',
    ...s.sale_items.map((x) => `${x.name} x${x.qty}  ${fmt(x.line_total)}`),
    '-----',
    s.discount ? `ก่อนลด ${fmt(s.subtotal)}` : '',
    s.discount ? `ส่วนลด -${fmt(s.discount)}` : '',
    `รวม ${fmt(s.total)}`,
    s.pay_method === 'cash' ? `รับเงินสด ${fmt(s.received)}  ทอน ${fmt(s.change)}` : 'ชำระโดย โอน/QR',
    shop?.receipt_footer ? '\n' + shop.receipt_footer : '',
  ]
    .filter(Boolean)
    .join('\n')
}

interface Props {
  sale: SaleWithItems
  shop?: ShopSettings
  onNext: () => void
}

export default function ReceiptModal({ sale, shop, onNext }: Props) {
  const [copied, setCopied] = useState<string>('คัดลอกใบเสร็จ')
  const nextRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    nextRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onNext()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onNext])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText(sale, shop))
      setCopied('คัดลอกแล้ว')
    } catch {
      setCopied('คัดลอกไม่ได้')
    }
  }

  return (
    <div className="dlg">
      <div className="box" role="dialog" aria-modal="true" aria-labelledby="dlgt">
        <div className="ok">
          <span><IconCheck /></span>
          <div id="dlgt">บันทึกการขายแล้ว</div>
        </div>
        <div className="rc">
          <div className="r">
            <b className="num">บิล {billNo(sale.bill_no)}</b>
            <span className="num">{thTime(sale.created_at)}</span>
          </div>
          <hr />
          {sale.sale_items.map((x) => (
            <div className="r" key={x.id}>
              <span>{x.name} ×{x.qty}</span>
              <span className="num">{fmt(x.line_total)}</span>
            </div>
          ))}
          <hr />
          {sale.discount > 0 && (
            <div className="r"><span>ส่วนลด</span><span className="num">−{fmt(sale.discount)}</span></div>
          )}
          <div className="r" style={{ fontSize: 20, fontWeight: 700 }}>
            <span>รวม</span><span className="num">{fmt(sale.total)}</span>
          </div>
          {sale.pay_method === 'cash' ? (
            <>
              <div className="r"><span>รับเงินสด</span><span className="num">{fmt(sale.received)}</span></div>
              <div className="r" style={{ fontSize: 28, fontWeight: 700, color: 'var(--gd)' }}>
                <span>เงินทอน</span><span className="num">{fmt(sale.change)}</span>
              </div>
            </>
          ) : (
            <div className="r"><span>ชำระโดย</span><span>โอน / QR</span></div>
          )}
        </div>
        <div className="row2">
          <button type="button" onClick={copy}>{copied}</button>
          <button type="button" className="pri" ref={nextRef} onClick={onNext}>บิลถัดไป</button>
        </div>
      </div>
    </div>
  )
}
