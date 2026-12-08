import { useId } from 'react'
import { money, weight } from './format'
import { purchaseTotal, validQuantity } from './weightPurchase'
import './quantity-selector.css'

export default function QuantitySelector({ available, pricePer100Kg, value, onChange, disabled = false }: { available: number; pricePer100Kg: number; value: number; onChange: (quantity: number) => void; disabled?: boolean }) {
  const id = useId(), wholeSteps = Math.floor(Math.round(available * 1000) / 100000)
  const hasRemainder = Math.round(available * 1000) % 100000 !== 0
  const count = Math.max(0, wholeSteps + (hasRemainder ? 1 : 0))
  const valid = validQuantity(value, available)
  const index = value === available ? count - 1 : Math.max(0, Math.round(value / 100) - 1)
  const quantityAt = (position: number) => position === count - 1 ? available : (position + 1) * 100
  const blocked = disabled || count === 0 || !Number.isSafeInteger(Math.round(available * 1000))
  return <div className="dist-quantity" aria-label="Chọn khối lượng mua"><div className="dist-quantity-heading"><label htmlFor={id}>Khối lượng mua</label><strong>{weight(value)} kg</strong></div>
    <p>Tồn khả dụng: <b>{weight(available)} kg</b>{available >= 100 ? ' · Tối thiểu thông thường 100 kg' : ' · Mua hết phần tồn cuối'}</p>
    <div className="dist-quantity-controls"><button type="button" disabled={blocked || index <= 0} aria-label="Giảm khối lượng" onClick={() => onChange(quantityAt(index-1))}>−</button><input id={id} type="range" min={0} max={Math.max(0,count-1)} step={1} value={Math.min(index,Math.max(0,count-1))} disabled={blocked || count <= 1} aria-valuetext={`${weight(value)} kg${value === available ? ', MAX' : ''}`} onChange={e => onChange(quantityAt(Number(e.target.value)))}/><button type="button" disabled={blocked || index >= count-1} aria-label="Tăng khối lượng" onClick={() => onChange(quantityAt(index+1))}>+</button><button type="button" disabled={blocked} aria-pressed={value === available} className="dist-quantity-max" onClick={() => onChange(available)}>MAX</button></div>
    {!valid && <p role="alert" className="dist-quantity-error">Tồn đã thay đổi. Hãy chọn lại khối lượng theo bước 100 kg hoặc MAX.</p>}
    <div className="dist-quantity-pricing"><span>{money(pricePer100Kg)}/100 kg <small>({money(pricePer100Kg/100)}/kg)</small></span><b>{money(purchaseTotal(value,pricePer100Kg))}</b></div>
    <p>Còn lại sau khi mua: {weight(Math.max(0,available-value))} kg. Giỏ hàng chưa giữ chỗ.</p>
  </div>
}
