import { useEffect, useState } from 'react'
import BarList from '../components/BarList'
import KpiRow from '../components/KpiRow'
import { useBills, useDailySummary, useRestoreSale, useSalesByDay, useTopProducts, useVoidSale } from '../hooks/useSales'
import { useToday } from '../hooks/useToday'
import { billsToCsv, downloadCsv } from '../lib/csv'
import { billNo, thShortDate, thTime, thWeekdayDay } from '../lib/date'
import { fmt } from '../lib/money'
import { thaiError } from '../lib/text'
import type { SaleWithItems } from '../lib/types'

export default function Report() {
  const today = useToday()
  const [date, setDate] = useState(today)
  const [prevToday, setPrevToday] = useState(today)

  // ข้ามเที่ยงคืนระหว่างเปิดหน้าอยู่ — ถ้ากำลังดู "วันนี้" ให้เลื่อนตาม
  if (today !== prevToday) {
    setPrevToday(today)
    if (date === prevToday) setDate(today)
  }
  const day = date

  const summary = useDailySummary(day)
  const top = useTopProducts(day, 8)
  const week = useSalesByDay(day, 7)
  const bills = useBills(day)

  const [csvMsg, setCsvMsg] = useState('')
  useEffect(() => setCsvMsg(''), [day])

  const title = day === today ? 'ยอดขายวันนี้' : 'ยอดขาย ' + thShortDate(day)
  const list = bills.data ?? []

  const copyCsv = async () => {
    try {
      await navigator.clipboard.writeText(billsToCsv(list))
      setCsvMsg(`คัดลอกแล้ว ${list.length} บิล`)
    } catch {
      setCsvMsg('คัดลอกไม่ได้')
    }
  }

  return (
    <div className="wrap rep">
      <div className="rhead">
        <h2>{title}</h2>
        <div>
          <label htmlFor="rdate">เลือกวันที่</label>
          <input id="rdate" type="date" className="num" value={day} max={today}
            onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
      </div>

      {summary.isError && <p className="msg-err">โหลดยอดไม่สำเร็จ · {thaiError(summary.error)}</p>}
      <KpiRow s={summary.data} />

      <div className="two">
        <section>
          <h3>สินค้าขายดี</h3>
          <BarList
            empty={top.isLoading ? 'กำลังโหลด…' : 'ยังไม่มีการขาย'}
            bars={(top.data ?? []).map((t) => ({ key: t.name, label: t.name, value: t.qty, display: `${t.qty.toLocaleString('th-TH')} ชิ้น` }))}
          />
        </section>
        <section>
            <h3>ยอดขาย 7 วันล่าสุด</h3>
            <BarList
              empty={week.isLoading ? 'กำลังโหลด…' : 'ไม่มีข้อมูล'}
              bars={(week.data ?? []).map((d) => ({
                key: d.day, label: thWeekdayDay(d.day), value: d.net_total, display: fmt(d.net_total), selected: d.day === day,
              }))}
            />
          </section>
      </div>

      <section style={{ marginTop: 28 }}>
        <h3>รายการบิล</h3>
        <div className="bills">
          {bills.isLoading ? (
            <p className="mute">กำลังโหลด…</p>
          ) : bills.isError ? (
            <p className="msg-err">โหลดบิลไม่สำเร็จ · {thaiError(bills.error)}</p>
          ) : list.length === 0 ? (
            <p className="mute">ไม่มีบิลในวันนี้</p>
          ) : (
            list.map((s) => <BillRow key={s.id} sale={s} />)
          )}
        </div>
        <div className="tools">
          <button type="button" onClick={copyCsv} disabled={!list.length}>คัดลอกเป็น CSV</button>
          <button type="button" onClick={() => downloadCsv(`ยอดขาย-${day}.csv`, billsToCsv(list))} disabled={!list.length}>
            ดาวน์โหลด CSV
          </button>
          <span className="msg-ok" role="status">{csvMsg}</span>
        </div>
      </section>
    </div>
  )
}

function BillRow({ sale: s }: { sale: SaleWithItems }) {
  const voidSale = useVoidSale()
  const restore = useRestoreSale()
  const [confirming, setConfirming] = useState(false)
  const [reason, setReason] = useState('')
  const [err, setErr] = useState('')
  const isVoid = s.status === 'void'
  const busy = voidSale.isPending || restore.isPending

  const doVoid = async () => {
    setErr('')
    try {
      await voidSale.mutateAsync({ id: s.id, reason })
      setConfirming(false)
      setReason('')
    } catch (e) {
      setErr(thaiError(e))
    }
  }
  const doRestore = async () => {
    setErr('')
    try {
      await restore.mutateAsync(s.id)
    } catch (e) {
      setErr(thaiError(e))
    }
  }

  return (
    <div className={'bill' + (isVoid ? ' void' : '')}>
      <b className="num">{billNo(s.bill_no)}</b>
      <div>
        {s.sale_items.map((x) => `${x.name}×${x.qty}`).join(', ')}
        <small>
          <span className="num">{thTime(s.created_at)}</span> · {s.pay_method === 'cash' ? 'เงินสด' : 'โอน/QR'}
          {s.discount > 0 && <> · ลด <span className="num">{fmt(s.discount)}</span></>}
          {isVoid && <> · ยกเลิกแล้ว{s.void_reason ? ` (${s.void_reason})` : ''}</>}
        </small>
      </div>
      <b className="num amt">{fmt(s.total)}</b>
      <div className="act">
        {isVoid ? (
          <button type="button" onClick={doRestore} disabled={busy}>{restore.isPending ? 'กำลังคืน…' : 'คืนบิล'}</button>
        ) : (
          !confirming && <button type="button" className="danger" onClick={() => setConfirming(true)}>ยกเลิกบิล</button>
        )}
      </div>
      {confirming && !isVoid && (
        <div className="confirm">
          <input placeholder="เหตุผล (ไม่บังคับ)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200}
            aria-label={`เหตุผลที่ยกเลิกบิล ${billNo(s.bill_no)}`} autoFocus />
          <button type="button" className="danger" onClick={doVoid} disabled={busy} style={{ background: 'var(--card)' }}>
            {voidSale.isPending ? 'กำลังยกเลิก…' : `ยืนยันยกเลิก ${billNo(s.bill_no)}`}
          </button>
          <button type="button" onClick={() => { setConfirming(false); setReason('') }} disabled={busy} style={{ background: 'var(--card)' }}>
            ไม่ยกเลิก
          </button>
        </div>
      )}
      {err && <div className="msg-err" style={{ gridColumn: '1/-1' }}>{err}</div>}
    </div>
  )
}
