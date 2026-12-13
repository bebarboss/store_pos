import { useEffect, useState, type FormEvent } from 'react'
import { useSaveSettings, useSettings } from '../hooks/useCatalog'
import { thaiError } from '../lib/text'

export default function Settings() {
  const settings = useSettings()
  const save = useSaveSettings()
  const [shopName, setShopName] = useState('')
  const [footer, setFooter] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (settings.data) {
      setShopName(settings.data.shop_name)
      setFooter(settings.data.receipt_footer ?? '')
    }
  }, [settings.data])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!shopName.trim()) return setMsg({ ok: false, text: 'กรุณาใส่ชื่อร้าน' })
    try {
      await save.mutateAsync({ shop_name: shopName.trim(), receipt_footer: footer.trim() })
      setMsg({ ok: true, text: 'บันทึกแล้ว' })
    } catch (err) {
      setMsg({ ok: false, text: 'บันทึกไม่สำเร็จ · ' + thaiError(err) })
    }
  }

  return (
    <div className="wrap prod" style={{ maxWidth: 640 }}>
      <h2 style={{ fontSize: 32, margin: '0 0 16px', lineHeight: 1.05 }}>ตั้งค่าร้าน</h2>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label htmlFor="sn">ชื่อร้าน</label>
          <input id="sn" maxLength={60} value={shopName} onChange={(e) => setShopName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="sf">ข้อความท้ายใบเสร็จ</label>
          <textarea id="sf" rows={3} maxLength={200} value={footer} onChange={(e) => setFooter(e.target.value)} />
          <small className="mute">ใช้ในใบเสร็จที่กด “คัดลอกใบเสร็จ”</small>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button className="pri" disabled={save.isPending || settings.isLoading}>{save.isPending ? 'กำลังบันทึก…' : 'บันทึก'}</button>
          {msg && <span className={msg.ok ? 'msg-ok' : 'msg-err'} role="status">{msg.text}</span>}
        </div>
      </form>
    </div>
  )
}
