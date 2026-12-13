import { useMemo, useState } from 'react'
import CategoryManager from '../components/CategoryManager'
import { ProductThumb } from '../components/ProductCard'
import ProductForm from '../components/ProductForm'
import { useCategories, useProducts, useSetProductActive } from '../hooks/useCatalog'
import { fmt } from '../lib/money'
import { thaiError } from '../lib/text'
import type { Product } from '../lib/types'

export default function Products() {
  const products = useProducts()
  const categories = useCategories()
  const setActive = useSetProductActive()
  const [editing, setEditing] = useState<Product | null>(null)
  const [showHidden, setShowHidden] = useState(false)
  const [armed, setArmed] = useState<string | null>(null)
  const [err, setErr] = useState('')

  const cats = categories.data ?? []
  const catName = useMemo(() => new Map(cats.map((c) => [c.id, c.name])), [cats])
  const catOrder = useMemo(() => new Map(cats.map((c, i) => [c.id, i])), [cats])

  const all = products.data ?? []
  const hiddenCount = all.filter((p) => !p.is_active).length
  // เรียงตามหมวด แล้วตามชื่อ
  const list = all
    .filter((p) => showHidden || p.is_active)
    .sort(
      (a, b) =>
        (catOrder.get(a.category_id ?? '') ?? 999) - (catOrder.get(b.category_id ?? '') ?? 999) ||
        a.name.localeCompare(b.name, 'th'),
    )

  const hide = async (p: Product) => {
    if (armed !== p.id) {
      setArmed(p.id)
      return
    }
    setArmed(null)
    setErr('')
    try {
      await setActive.mutateAsync({ id: p.id, active: false })
      if (editing?.id === p.id) setEditing(null)
    } catch (e) {
      setErr(thaiError(e))
    }
  }
  const unhide = async (p: Product) => {
    setErr('')
    try {
      await setActive.mutateAsync({ id: p.id, active: true })
    } catch (e) {
      setErr(thaiError(e))
    }
  }

  return (
    <div className="wrap prod">
      <h2 style={{ fontSize: 32, margin: 0, lineHeight: 1.05 }}>สินค้าในร้าน</h2>
      <ProductForm editing={editing} categories={cats} onDone={() => setEditing(null)} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <h3 style={{ margin: 0 }}>รายการสินค้า <span className="mute num" style={{ fontWeight: 500 }}>({all.length - hiddenCount})</span></h3>
        <label className="chk">
          <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
          แสดงสินค้าที่ซ่อน{hiddenCount > 0 && ` (${hiddenCount})`}
        </label>
      </div>
      {err && <p className="msg-err">{err}</p>}

      <div>
        {products.isLoading ? (
          <p className="mute">กำลังโหลด…</p>
        ) : list.length === 0 ? (
          <div className="empty">ยังไม่มีสินค้า เพิ่มด้านบนได้เลย</div>
        ) : (
          list.map((p) => (
            <div className={'pl' + (p.is_active ? '' : ' hidden-p')} key={p.id}>
              <ProductThumb product={p} className="th" />
              <div>
                {p.name}
                <small>{(p.category_id && catName.get(p.category_id)) || 'ไม่มีหมวด'}{!p.is_active && ' · ซ่อนอยู่'}</small>
              </div>
              <b className="num">{fmt(p.price)}</b>
              <div className="pl-act">
                <button type="button" onClick={() => { setEditing(p); window.scrollTo(0, 0); document.querySelector('main')?.scrollTo(0, 0) }}>
                  แก้ไข
                </button>
                {p.is_active ? (
                  <button type="button" className="danger" onClick={() => hide(p)} onBlur={() => armed === p.id && setArmed(null)}
                    disabled={setActive.isPending}>
                    {armed === p.id ? 'ยืนยันลบ?' : 'ลบ'}
                  </button>
                ) : (
                  <button type="button" onClick={() => unhide(p)} disabled={setActive.isPending}>กู้คืน</button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <CategoryManager categories={cats} products={all} />
    </div>
  )
}
