import { fmt } from '../lib/money'
import type { DailySummary } from '../lib/types'

export default function KpiRow({ s }: { s?: DailySummary }) {
  const v = s ?? { net_total: 0, bill_count: 0, cash_total: 0, transfer_total: 0, avg_per_bill: 0, void_count: 0 }
  return (
    <div className="kpi">
      <div className="hero"><span>ยอดขายสุทธิ</span><b className="num">{fmt(v.net_total)}</b></div>
      <div>
        <span>จำนวนบิล{v.void_count > 0 && ` (ยกเลิก ${v.void_count})`}</span>
        <b className="num">{v.bill_count.toLocaleString('th-TH')}</b>
      </div>
      <div><span>เงินสด</span><b className="num">{fmt(v.cash_total)}</b></div>
      <div><span>โอน / QR</span><b className="num">{fmt(v.transfer_total)}</b></div>
      <div><span>เฉลี่ยต่อบิล</span><b className="num">{fmt(v.avg_per_bill)}</b></div>
    </div>
  )
}
