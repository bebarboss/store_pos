import { forwardRef } from 'react'
import { fmt } from '../lib/money'
import type { PayMethod } from '../lib/types'
import CashPanel from './CashPanel'

export interface CartViewLine {
  productId: string
  name: string
  price: number
  qty: number
}

interface Props {
  lines: CartViewLine[]
  subtotal: number
  total: number
  discount: string
  onDiscount: (v: string) => void
  method: PayMethod
  onMethod: (m: PayMethod) => void
  received: string
  onReceived: (v: string) => void
  onQty: (productId: string, delta: number) => void
  onClear: () => void
  onPay: () => void
  canPay: boolean
  busy: boolean
  error: string | null
}

const Cart = forwardRef<HTMLElement, Props>(function Cart(p, ref) {
  return (
    <aside className="cart" ref={ref} aria-label="ตะกร้า">
      <h2>
        ตะกร้า
        {p.lines.length > 0 && <button type="button" onClick={p.onClear} disabled={p.busy}>ล้าง</button>}
      </h2>

      <div className="lines">
        {p.lines.length === 0 ? (
          <p className="mute" style={{ margin: '8px 0 12px' }}>แตะสินค้าเพื่อเพิ่มลงตะกร้า</p>
        ) : (
          p.lines.map((l) => (
            <div className="li" key={l.productId}>
              <div>
                {l.name}
                <small className="num">{fmt(l.price)} / ชิ้น</small>
              </div>
              <div className="qty">
                <button type="button" aria-label={`ลด ${l.name}`} onClick={() => p.onQty(l.productId, -1)} disabled={p.busy}>−</button>
                <span className="num">{l.qty}</span>
                <button type="button" aria-label={`เพิ่ม ${l.name}`} onClick={() => p.onQty(l.productId, 1)} disabled={p.busy}>+</button>
              </div>
              <b className="num">{fmt(l.price * l.qty)}</b>
            </div>
          ))
        )}
      </div>

      <div className="row2">
        <div>
          <label htmlFor="disc">ส่วนลด (บาท)</label>
          <input id="disc" className="num" type="number" min="0" step="any" inputMode="decimal"
            placeholder="ส่วนลด (บาท)" value={p.discount} onChange={(e) => p.onDiscount(e.target.value)} />
        </div>
        <div>
          <label>ยอดก่อนลด</label>
          <div className="num" style={{ fontSize: 18, color: 'var(--mute)', textAlign: 'end' }}>ก่อนลด {fmt(p.subtotal)}</div>
        </div>
      </div>

      <div className="tot">
        <span>ยอดชำระ</span>
        <span className="big num">{fmt(p.total)}</span>
      </div>

      <div className="seg" role="group" aria-label="วิธีชำระเงิน">
        <button type="button" aria-pressed={p.method === 'cash'} onClick={() => p.onMethod('cash')}>เงินสด</button>
        <button type="button" aria-pressed={p.method === 'transfer'} onClick={() => p.onMethod('transfer')}>โอน / QR</button>
      </div>

      {p.method === 'cash' && <CashPanel total={p.total} received={p.received} onReceived={p.onReceived} />}

      {p.error && <div className="err" role="alert">{p.error}</div>}

      <button type="button" className="pay pri" disabled={!p.canPay || p.busy} onClick={p.onPay}>
        {p.busy ? 'กำลังบันทึก…' : 'ยืนยันการขาย'}
      </button>
    </aside>
  )
})

export default Cart
