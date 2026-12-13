import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Cart, { type CartViewLine } from '../components/Cart'
import ProductCard from '../components/ProductCard'
import ReceiptModal from '../components/ReceiptModal'
import { useCategories, useProducts, useSettings } from '../hooks/useCatalog'
import { useCreateSale } from '../hooks/useSales'
import { cartTotals, fmt, parseMoney } from '../lib/money'
import { thaiError } from '../lib/text'
import type { CartLine, PayMethod, SaleWithItems } from '../lib/types'

const ALL = '__all__'
const NONE = '__none__'

export default function Sell() {
  const products = useProducts()
  const categories = useCategories()
  const settings = useSettings()
  const createSale = useCreateSale()

  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>(ALL)
  const [cart, setCart] = useState<CartLine[]>([])
  const [discount, setDiscount] = useState('')
  const [method, setMethod] = useState<PayMethod>('cash')
  const [received, setReceived] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<SaleWithItems | null>(null)
  const busyRef = useRef(false)
  const cartRef = useRef<HTMLElement>(null)

  const active = useMemo(() => (products.data ?? []).filter((p) => p.is_active), [products.data])
  const byId = useMemo(() => new Map(active.map((p) => [p.id, p])), [active])
  const catOrder = useMemo(() => new Map((categories.data ?? []).map((c, i) => [c.id, i])), [categories.data])

  // สินค้าที่ถูกซ่อน/ลบจากเครื่องอื่น ให้หลุดจากตะกร้า
  useEffect(() => {
    if (!products.data) return
    setCart((c) => (c.every((l) => byId.has(l.productId)) ? c : c.filter((l) => byId.has(l.productId))))
  }, [byId, products.data])

  // หมวดที่มีสินค้าจริง (+ "ไม่มีหมวด" ถ้ามี)
  const catPills = useMemo(() => {
    const used = new Set(active.map((p) => p.category_id ?? NONE))
    const list = (categories.data ?? []).filter((c) => used.has(c.id)).map((c) => ({ id: c.id, name: c.name }))
    if (used.has(NONE)) list.push({ id: NONE, name: 'ไม่มีหมวด' })
    return list
  }, [active, categories.data])

  useEffect(() => {
    if (cat !== ALL && !catPills.some((c) => c.id === cat)) setCat(ALL)
  }, [cat, catPills])

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase()
    return active
      .filter((p) => cat === ALL || (p.category_id ?? NONE) === cat)
      .filter((p) => !term || p.name.toLowerCase().includes(term))
      .sort(
        (a, b) =>
          (catOrder.get(a.category_id ?? '') ?? 999) - (catOrder.get(b.category_id ?? '') ?? 999) ||
          a.sort_order - b.sort_order ||
          a.name.localeCompare(b.name, 'th'),
      )
  }, [active, cat, q, catOrder])

  const qtyById = useMemo(() => new Map(cart.map((l) => [l.productId, l.qty])), [cart])

  const lines: CartViewLine[] = useMemo(
    () =>
      cart.flatMap((l) => {
        const p = byId.get(l.productId)
        return p ? [{ productId: p.id, name: p.name, price: p.price, qty: l.qty }] : []
      }),
    [cart, byId],
  )
  const { subtotal, total } = cartTotals(lines, parseMoney(discount))
  const itemCount = lines.reduce((s, l) => s + l.qty, 0)

  const recvNum = Number(received)
  const cashShort = method === 'cash' && received !== '' && (!Number.isFinite(recvNum) || recvNum < total)
  const canPay = lines.length > 0 && !cashShort && navigator.onLine !== false

  const add = useCallback((id: string) => {
    setError(null)
    setCart((c) => {
      const i = c.findIndex((l) => l.productId === id)
      if (i < 0) return [...c, { productId: id, qty: 1 }]
      const next = [...c]
      next[i] = { ...next[i], qty: next[i].qty + 1 }
      return next
    })
  }, [])

  const changeQty = (id: string, d: number) =>
    setCart((c) => c.map((l) => (l.productId === id ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0))

  const reset = () => {
    setCart([])
    setDiscount('')
    setReceived('')
    setMethod('cash')
    setError(null)
  }

  const pay = async () => {
    if (busyRef.current || !canPay) return
    busyRef.current = true
    setError(null)
    try {
      const sale = await createSale.mutateAsync({
        lines: lines.map((l) => ({ productId: l.productId, qty: l.qty })),
        discount: parseMoney(discount),
        payMethod: method,
        received: method === 'cash' && received !== '' ? recvNum : null,
      })
      setReceipt(sale)
    } catch (e) {
      // ห้ามล้างตะกร้า ให้กดลองใหม่ได้
      setError('บันทึกไม่สำเร็จ ลองอีกครั้ง · ' + thaiError(e))
    } finally {
      busyRef.current = false
    }
  }

  const nextBill = useCallback(() => {
    setReceipt(null)
    reset()
    window.scrollTo(0, 0)
  }, [])

  return (
    <>
      {error && (
        <div className="errbar" role="alert">
          {error}
          <button type="button" onClick={pay} disabled={createSale.isPending}>ลองอีกครั้ง</button>
        </div>
      )}
      <div className="wrap sell">
        <section aria-label="เมนู">
          <div className="bar">
            <input type="search" placeholder="ค้นหาสินค้า…" autoComplete="off" value={q}
              onChange={(e) => setQ(e.target.value)} aria-label="ค้นหาสินค้า" />
          </div>
          <div className="cats" role="group" aria-label="หมวดหมู่">
            <button type="button" aria-pressed={cat === ALL} onClick={() => setCat(ALL)}>ทั้งหมด</button>
            {catPills.map((c) => (
              <button type="button" key={c.id} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</button>
            ))}
          </div>
          <div className="grid">
            {products.isLoading ? (
              <div className="empty">กำลังโหลดเมนู…</div>
            ) : products.isError ? (
              <div className="empty">โหลดเมนูไม่สำเร็จ · {thaiError(products.error)}{' '}
                <button type="button" onClick={() => products.refetch()}>ลองใหม่</button></div>
            ) : active.length === 0 ? (
              <div className="empty">ยังไม่มีสินค้า — เพิ่มได้ที่แท็บ “สินค้า”</div>
            ) : visible.length === 0 ? (
              <div className="empty">ไม่พบสินค้า</div>
            ) : (
              visible.map((p) => <ProductCard key={p.id} product={p} qty={qtyById.get(p.id) ?? 0} onAdd={add} />)
            )}
          </div>
        </section>

        <Cart
          ref={cartRef}
          lines={lines}
          subtotal={subtotal}
          total={total}
          discount={discount}
          onDiscount={setDiscount}
          method={method}
          onMethod={setMethod}
          received={received}
          onReceived={setReceived}
          onQty={changeQty}
          onClear={reset}
          onPay={pay}
          canPay={canPay}
          busy={createSale.isPending}
          error={error ? 'บันทึกไม่สำเร็จ ลองอีกครั้ง' : null}
        />
      </div>

      <div className="mbar">
        <button type="button" className="pri" onClick={() => cartRef.current?.scrollIntoView({ behavior: 'smooth' })}>
          ตะกร้า <span className="num">{itemCount}</span> ชิ้น · <span className="num">{fmt(total)}</span>
        </button>
      </div>

      {receipt && <ReceiptModal sale={receipt} shop={settings.data} onNext={nextBill} />}
    </>
  )
}
