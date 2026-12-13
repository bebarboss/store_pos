import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { useSaveProduct } from '../hooks/useCatalog'
import { shrinkImage } from '../lib/image'
import { imageUrl } from '../lib/supabase'
import { thaiError } from '../lib/text'
import type { Category, Product } from '../lib/types'

interface Props {
  editing: Product | null
  categories: Category[]
  onDone: () => void
}

export default function ProductForm({ editing, categories, onDone }: Props) {
  const save = useSaveProduct()
  const fileRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [cat, setCat] = useState('')
  // undefined = ไม่เปลี่ยนรูป, null = ลบรูป, Blob = รูปใหม่ (ย่อแล้ว ยังไม่อัปโหลดจนกดบันทึก)
  const [image, setImage] = useState<Blob | null | undefined>(undefined)
  const [preview, setPreview] = useState<string | null>(null)
  const [imgMsg, setImgMsg] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [over, setOver] = useState(false)
  const [shrinking, setShrinking] = useState(false)

  // เติมฟอร์มเมื่อเลือกแก้ไข
  useEffect(() => {
    setName(editing?.name ?? '')
    setPrice(editing ? String(editing.price) : '')
    setCat(editing ? categories.find((c) => c.id === editing.category_id)?.name ?? '' : '')
    setImage(undefined)
    setImgMsg('')
    setMsg(null)
    if (editing) nameRef.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id])

  // preview จาก blob ที่ย่อแล้ว
  useEffect(() => {
    if (image instanceof Blob) {
      const u = URL.createObjectURL(image)
      setPreview(u)
      return () => URL.revokeObjectURL(u)
    }
    setPreview(image === null ? null : imageUrl(editing?.image_path))
  }, [image, editing?.image_path])

  const takeFile = async (f: File | undefined) => {
    if (!f) return
    if (!/^image\//.test(f.type) && !/\.(heic|heif)$/i.test(f.name)) {
      setImgMsg('ไฟล์นี้ไม่ใช่รูปภาพ')
      return
    }
    setImgMsg('')
    setShrinking(true)
    try {
      setImage(await shrinkImage(f, 600, 0.82))
    } catch (e) {
      setImgMsg(thaiError(e))
    } finally {
      setShrinking(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    takeFile(e.dataTransfer.files[0])
  }

  const reset = () => {
    setName('')
    setPrice('')
    setCat('')
    setImage(undefined)
    setImgMsg('')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    const p = Number(price)
    if (!n) return setMsg({ ok: false, text: 'กรุณาใส่ชื่อสินค้า' })
    if (price === '' || !Number.isFinite(p) || p < 0) return setMsg({ ok: false, text: 'ราคาไม่ถูกต้อง' })
    setMsg(null)
    try {
      await save.mutateAsync({
        id: editing?.id,
        name: n,
        price: Math.round(p * 100) / 100,
        categoryName: cat,
        image,
        oldImagePath: editing?.image_path ?? null,
      })
      setMsg({ ok: true, text: editing ? `บันทึก “${n}” แล้ว` : `เพิ่ม “${n}” แล้ว` })
      reset()
      onDone()
      nameRef.current?.focus()
    } catch (err) {
      setMsg({ ok: false, text: 'บันทึกไม่สำเร็จ · ' + thaiError(err) })
    }
  }

  const busy = save.isPending || shrinking
  const hasImage = Boolean(preview)

  return (
    <>
      <form className="pf" onSubmit={submit} noValidate>
        <div className="imgbox">
          <label>รูปเมนู</label>
          <button type="button" className={'drop' + (over ? ' over' : '')} aria-label="เลือกหรือถ่ายรูปเมนู"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}>
            {shrinking ? 'กำลังย่อรูป…' : preview ? <img src={preview} alt="ตัวอย่างรูปเมนู" /> : <>แตะเพื่อ<br />เลือกรูป</>}
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => takeFile(e.target.files?.[0])} />
          {hasImage && (
            <div className="imgbtns">
              <button type="button" onClick={() => setImage(null)} disabled={busy}>ลบรูป</button>
            </div>
          )}
          {imgMsg && <span className="imgmsg">{imgMsg}</span>}
        </div>
        <div>
          <label htmlFor="pn">ชื่อสินค้า</label>
          <input id="pn" ref={nameRef} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="pp">ราคา (บาท)</label>
          <input id="pp" className="num" type="number" min="0" step="any" inputMode="decimal" value={price}
            onChange={(e) => setPrice(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="pc">หมวดหมู่</label>
          <input id="pc" list="catlist" placeholder="เลือกหรือพิมพ์หมวดใหม่" maxLength={40} value={cat}
            onChange={(e) => setCat(e.target.value)} />
          <datalist id="catlist">
            {categories.map((c) => <option key={c.id} value={c.name} />)}
          </datalist>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="pri" disabled={busy}>{save.isPending ? 'กำลังบันทึก…' : editing ? 'บันทึก' : 'เพิ่ม'}</button>
          {editing && <button type="button" onClick={() => { reset(); onDone() }} disabled={save.isPending}>ยกเลิก</button>}
        </div>
      </form>
      {msg && <p className={msg.ok ? 'msg-ok' : 'msg-err'} role="status" style={{ marginTop: -6 }}>{msg.text}</p>}
    </>
  )
}
