import { Link, useNavigate, useOutletContext } from 'react-router'
import AppIcon from '@/components/common/AppIcon'
import { Eye, Trash2 } from 'lucide-react'
import DistributorFade from '@/features/distributor-orders/DistributorFade'
import LotImage from '@/features/distributor-orders/LotImage'
import QuantitySelector from '@/features/distributor-orders/QuantitySelector'
import { selectedTotal, selectedWeight, validQuantity } from '@/features/distributor-orders/weightPurchase'
import { useEffect, useState } from 'react'
import { getDistributorLot } from '@/services/orderService'
import type { DistributorLotDetail } from '@/types/order'
import { ROUTES } from '@/constants/routes'
import type { DistributorOutletContext } from '@/layouts/DistributorLayout'
import { money, panel, primary, weight } from '@/features/distributor-orders/format'

export default function DistributorCartPage() {
  const navigate = useNavigate()
  const { selectedLots, setSelectedLots } = useOutletContext<DistributorOutletContext>()
  const [live, setLive] = useState<Record<number, DistributorLotDetail | null>>({}), [validatedKey, setValidatedKey] = useState<string | null>(null), [attempt, setAttempt] = useState(0)
  const batchIds = selectedLots.map(l => l.batchId).sort((a,b) => a-b).join(',')
  const validationKey = `${batchIds}:${attempt}`, checking = validatedKey !== validationKey
  useEffect(() => {
    const controller = new AbortController()
    const ids = batchIds ? batchIds.split(',').map(Number) : []
    void Promise.all(ids.map(async id => { try { return [id, await getDistributorLot(id, controller.signal)] as const } catch { return [id, null] as const } })).then(rows => { if (!controller.signal.aborted) { setLive(Object.fromEntries(rows)); setValidatedKey(validationKey) } })
    return () => controller.abort()
  }, [batchIds, validationKey])
  const stale = (lot: (typeof selectedLots)[number]) => !live[lot.batchId]?.canPurchase || live[lot.batchId]?.pricePer100Kg !== lot.pricePer100Kg || live[lot.batchId]?.weightKg !== lot.weightKg
  const invalid = checking || selectedLots.some(lot => stale(lot) || !validQuantity(selectedWeight(lot), lot.weightKg))
  const totalWeight = selectedLots.reduce((sum, lot) => sum + selectedWeight(lot), 0)
  const totalPrice = selectedLots.reduce((sum, lot) => sum + selectedTotal(lot), 0)
  return <div className="dist-cart-page">
    <header className="dist-cart-heading"><div><p className="dist-breadcrumb">Mua hàng <span>/</span> Giỏ lô hàng</p><h1>Giỏ lô hàng</h1><p className="dist-page-description">Kiểm tra và điều chỉnh khối lượng theo từng lô trước khi tạo đơn.</p></div><Link to={ROUTES.DISTRIBUTOR_CATALOG}>← Tiếp tục mua hàng</Link></header>
    <DistributorFade changeKey={JSON.stringify(selectedLots.map(lot => lot.batchId))}>
    {selectedLots.length === 0 ? <section className={panel + ' dist-cart-empty'}><span><AppIcon name="shoppingBag" /></span><h2>Giỏ lô hàng đang trống</h2><p>Chọn các lô phù hợp trong danh mục để bắt đầu tạo đơn.</p><Link className={primary} to={ROUTES.DISTRIBUTOR_CATALOG}>Khám phá lô hàng</Link></section> :
      <div className="dist-cart-layout">
        <section className={panel + ' dist-cart-items'} aria-label="Lô hàng đã chọn">
          <div className="dist-cart-items-heading"><b>Các lô đã chọn</b><span>{selectedLots.length}/20 lô</span></div>
          <button type="button" disabled={checking} onClick={() => setAttempt(a => a+1)} className="mb-3 rounded-lg border px-3 py-2 text-sm text-emerald-700">{checking ? 'Đang kiểm tra giá và tồn...' : 'Kiểm tra lại giá và tồn kho'}</button>
          {selectedLots.map(lot => <article className="dist-cart-item" key={lot.batchId}>
            <div className="dist-cart-item-image"><LotImage imageUrl={lot.imageUrl} name={lot.productName} /></div>
            <div className="dist-cart-item-info"><Link to={ROUTES.DISTRIBUTOR_LOT_DETAIL.replace(':id', String(lot.batchId))} className="dist-cart-item-title">{lot.productName}</Link><span>{lot.batchCode} · {lot.supplierName}</span><span>Hạng {lot.qualityGrade ?? 'Chưa phân hạng'} · Mua theo kg</span><QuantitySelector disabled={checking || stale(lot)} available={lot.weightKg} pricePer100Kg={lot.pricePer100Kg ?? 0} value={selectedWeight(lot)} onChange={requestedWeightKg => setSelectedLots(current => current.map(item => item.batchId === lot.batchId ? { ...item, requestedWeightKg } : item))}/>{!checking && stale(lot) && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">{live[lot.batchId]?.canPurchase ? <>Giá hoặc tồn đã thay đổi: {money(live[lot.batchId]!.pricePer100Kg ?? 0)}/100 kg · {weight(live[lot.batchId]!.weightKg)} kg khả dụng.<button type="button" className="mt-2 block font-semibold underline" onClick={() => setSelectedLots(current => current.map(item => item.batchId === lot.batchId ? { ...live[lot.batchId]!, wholeLotPrice: 0, requestedWeightKg: selectedWeight(item) } : item))}>Xác nhận giá mới và chọn lại khối lượng</button></> : 'Lô không còn khả dụng hoặc chưa kiểm tra được. Thử kiểm tra lại hoặc bỏ lô khỏi giỏ.'}</div>}</div>
            <div className="dist-cart-item-actions"><Link title="Xem chi tiết lô" aria-label={'Xem chi tiết ' + lot.batchCode} to={ROUTES.DISTRIBUTOR_LOT_DETAIL.replace(':id', String(lot.batchId))}><Eye size={18} aria-hidden="true" /></Link><button type="button" title="Bỏ lô khỏi giỏ" aria-label={'Bỏ ' + lot.batchCode + ' khỏi giỏ'} onClick={() => setSelectedLots(current => current.filter(item => item.batchId !== lot.batchId))}><Trash2 size={18} aria-hidden="true" /></button></div>
          </article>)}
        </section>
        <aside className={panel + ' dist-cart-summary'}><h2>Tóm tắt đơn hàng</h2><div><span>Tổng số lô</span><b>{selectedLots.length}</b></div><div><span>Tổng khối lượng</span><b>{weight(totalWeight)} kg</b></div><div className="dist-cart-total"><span>Tổng giá trị dự kiến</span><strong>{money(totalPrice)}</strong></div><p>Thêm vào giỏ chưa giữ hàng. Giá và tồn kho được kiểm tra lại khi gửi đơn; giữ chỗ chỉ có hiệu lực khi gửi thành công.</p><button className={primary} disabled={invalid} type="button" onClick={() => navigate(ROUTES.DISTRIBUTOR_ORDER_CREATE, { state: { lots: selectedLots } })}>Tiến hành đặt hàng</button></aside>
      </div>}
    </DistributorFade>
  </div>
}
