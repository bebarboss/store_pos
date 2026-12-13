import { memo } from 'react'
import { fmt } from '../lib/money'
import { imageUrl } from '../lib/supabase'
import { initialOf } from '../lib/text'
import type { Product } from '../lib/types'

export function ProductThumb({ product, className }: { product: Pick<Product, 'name' | 'image_path'>; className: string }) {
  const src = imageUrl(product.image_path)
  return src ? (
    <img className={className} src={src} alt="" loading="lazy" decoding="async" draggable={false} />
  ) : (
    <span className="no" aria-hidden="true">{initialOf(product.name)}</span>
  )
}

interface Props {
  product: Product
  qty: number
  onAdd: (id: string) => void
}

function ProductCard({ product, qty, onAdd }: Props) {
  return (
    <button type="button" className="p" onClick={() => onAdd(product.id)}
      aria-label={`${product.name} ${fmt(product.price)}${qty ? ` ในตะกร้า ${qty} ชิ้น` : ''}`}>
      {qty > 0 && <i className="badge num">{qty}</i>}
      <ProductThumb product={product} className="ph" />
      <span className="tx">
        <span>{product.name}</span>
        <b className="num">{fmt(product.price)}</b>
      </span>
    </button>
  )
}

export default memo(ProductCard)
