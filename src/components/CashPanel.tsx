import { fmt, quickCash } from '../lib/money'

interface Props {
  total: number
  received: string
  onReceived: (v: string) => void
}

/** ช่องรับเงิน + ปุ่มลัด + เงินทอน (แสดง "ขาด ฿xx" สีแดงถ้าไม่พอ) */
export default function CashPanel({ total, received, onReceived }: Props) {
  const recv = Number(received)
  const has = received !== '' && Number.isFinite(recv)
  const change = has ? Math.round((recv - total) * 100) / 100 : 0
  const short = has && change < 0
  const quick = quickCash(total)

  return (
    <div>
      <label htmlFor="recv">รับเงินมา</label>
      <input id="recv" className="num" type="number" min="0" step="any" inputMode="decimal"
        placeholder="รับเงินมา (บาท)" value={received} onChange={(e) => onReceived(e.target.value)} />
      {total > 0 && (
        <div className="quick">
          <button type="button" className="num" onClick={() => onReceived(String(total))}>พอดี</button>
          {quick.map((v) => (
            <button type="button" key={v} className="num" onClick={() => onReceived(String(v))}>{fmt(v)}</button>
          ))}
        </div>
      )}
      <div className="tot">
        <span>เงินทอน</span>
        <span className="num" style={{ fontSize: 26, fontWeight: 700, color: short ? 'var(--red)' : undefined }}
          aria-live="polite">
          {short ? 'ขาด ' + fmt(-change) : fmt(has ? change : 0)}
        </span>
      </div>
    </div>
  )
}
