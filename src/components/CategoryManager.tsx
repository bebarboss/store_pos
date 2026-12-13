import { useState } from 'react'
import { useDeleteCategory, useRenameCategory } from '../hooks/useCatalog'
import { thaiError } from '../lib/text'
import type { Category, Product } from '../lib/types'

export default function CategoryManager({ categories, products }: { categories: Category[]; products: Product[] }) {
  return (
    <section style={{ marginTop: 32 }}>
      <h3>หมวดหมู่</h3>
      {categories.length === 0 ? (
        <p className="mute">ยังไม่มีหมวด พิมพ์ชื่อหมวดใหม่ในช่อง “หมวดหมู่” ตอนเพิ่มสินค้าได้เลย</p>
      ) : (
        categories.map((c) => (
          <CategoryRow key={c.id} cat={c} count={products.filter((p) => p.category_id === c.id).length} />
        ))
      )}
    </section>
  )
}

function CategoryRow({ cat, count }: { cat: Category; count: number }) {
  const rename = useRenameCategory()
  const del = useDeleteCategory()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(cat.name)
  const [armed, setArmed] = useState(false)
  const [err, setErr] = useState('')

  const saveName = async () => {
    const n = name.trim()
    if (!n || n === cat.name) return setEditing(false)
    setErr('')
    try {
      await rename.mutateAsync({ id: cat.id, name: n })
      setEditing(false)
    } catch (e) {
      setErr(thaiError(e))
    }
  }
  const remove = async () => {
    if (!armed) {
      setArmed(true)
      setTimeout(() => setArmed(false), 4000)
      return
    }
    setErr('')
    try {
      await del.mutateAsync(cat.id)
    } catch (e) {
      setErr(thaiError(e))
    }
  }

  return (
    <div className="catrow">
      {editing ? (
        <input value={name} maxLength={40} autoFocus aria-label="ชื่อหมวด" onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') { setName(cat.name); setEditing(false) } }} />
      ) : (
        <div>
          {cat.name} <small className="mute">· {count} รายการ</small>
          {err && <div className="msg-err">{err}</div>}
        </div>
      )}
      {editing ? (
        <>
          <button type="button" className="pri" onClick={saveName} disabled={rename.isPending}>บันทึก</button>
          <button type="button" onClick={() => { setName(cat.name); setEditing(false) }}>ยกเลิก</button>
        </>
      ) : (
        <>
          <button type="button" onClick={() => { setName(cat.name); setEditing(true) }}>เปลี่ยนชื่อ</button>
          <button type="button" className="danger" onClick={remove} disabled={del.isPending}
            title="สินค้าในหมวดนี้จะไม่มีหมวด">
            {armed ? 'ยืนยันลบ?' : 'ลบ'}
          </button>
        </>
      )}
    </div>
  )
}
