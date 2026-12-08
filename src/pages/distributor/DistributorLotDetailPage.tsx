import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext, useParams } from 'react-router'
import DistributorFade from '@/features/distributor-orders/DistributorFade'
import { ROUTES } from '@/constants/routes'
import DistributorFloatingCartBar from '@/pages/distributor/DistributorFloatingCartBar'
import { getDistributorLot } from '@/services/orderService'
import type { CatalogLot } from '@/types/order'
import { DistributorHeader } from '@/features/distributor-orders/shared'
import { date, money, panel, primary, timestamp, weight } from '@/features/distributor-orders/format'
import { useDistributorResource } from '@/features/distributor-orders/useDistributorResource'
import ProductBatchQrCodeCard from '@/features/operation/components/ProductBatchQrCodeCard'
import { getDistributorLotQrCode } from '@/services/qrCodeService'
import type { DistributorOutletContext } from '@/layouts/DistributorLayout'
import LotImage from '@/features/distributor-orders/LotImage'
import QuantitySelector from '@/features/distributor-orders/QuantitySelector'
import { initialQuantity, selectedWeight } from '@/features/distributor-orders/weightPurchase'

const batchLabels: Record<string, string> = { IN_STOCK: 'Trong kho', RESERVED: 'Đã giữ hàng', ISSUED: 'Đã xuất kho', PARTIALLY_ISSUED: 'Đã xuất một phần', REJECTED: 'Bị từ chối', QUARANTINE: 'Cách ly', CANCELLED: 'Đã hủy' }
const range = (min: number | null, max: number | null, unit: string) => min == null && max == null ? 'Chưa có thông tin' : `${min ?? '—'} đến ${max ?? '—'} ${unit}`

export default function DistributorLotDetailPage() {
  const id = Number(useParams().id)
  const outlet = useOutletContext<DistributorOutletContext | null>()
  const setBatchContext = outlet?.setBatchContext
  const selected = outlet?.selectedLots ?? []
  const setSelectedLots = outlet?.setSelectedLots
  const result = useDistributorResource(useCallback((signal: AbortSignal) => getDistributorLot(id, signal), [id]))
  const lot = result.data
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const chosen = selected.find(item => item.batchId === lot?.batchId)
  const quantity = chosen ? selectedWeight(chosen) : lot ? quantities[lot.batchId] ?? initialQuantity(lot.weightKg) : 0
  const batchId = lot?.batchId ?? null
  const batchCode = lot?.batchCode ?? null

  useEffect(() => {
    setBatchContext?.({ batchId, batchCode })
    return () => {
      setBatchContext?.({ batchId: null, batchCode: null })
    }
  }, [batchId, batchCode, setBatchContext])

  function choose() {
    if (!lot?.canPurchase || lot.pricePer100Kg == null || !setSelectedLots) return
    const chosen: CatalogLot = { ...lot, wholeLotPrice: 0, requestedWeightKg: quantity }
    setSelectedLots(current => current.some(item => item.batchId === lot.batchId)
      ? current.filter(item => item.batchId !== lot.batchId)
      : current.length < 20 ? [...current, chosen] : current)
  }
  const isSelected = Boolean(lot && selected.some(item => item.batchId === lot.batchId))
  return <div className="dist-lot-page mx-auto max-w-[1100px] space-y-5">
    <DistributorHeader icon="package" title="Chi tiết lô hàng" description="Xem nguồn gốc, kiểm định, quy cách và giá trên 100 kg trước khi chọn khối lượng." />
    <Link to={ROUTES.DISTRIBUTOR_CATALOG} state={{ selectedLots: selected }} className="inline-block text-sm font-semibold text-emerald-700">← Quay lại lô hàng đang bán</Link>
    {result.error && <div role="alert" className="rounded-lg bg-rose-50 p-4 text-rose-700">{result.error} <button onClick={result.reload} className="underline">Thử lại</button></div>}
    <DistributorFade changeKey={result.loading ? 'loading' : String(lot?.batchId ?? 'empty')} aria-busy={result.loading}>
    {result.loading ? <p role="status">Đang tải chi tiết lô...</p> : lot && <div className="dist-lot-detail-grid">
      <section className={panel + " dist-lot-overview"}><div className="dist-lot-product-photo"><LotImage imageUrl={lot.imageUrl} name={lot.productName} /></div><div className="dist-lot-product-copy"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-mono text-sm text-emerald-700">{lot.batchCode}</p><h2 className="mt-2 text-xl font-bold">{lot.productName}</h2></div><span className="h-fit rounded-full bg-emerald-50 px-3 py-1 text-sm text-emerald-800">{batchLabels[lot.batchStatus] ?? lot.batchStatus}</span></div>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Loại nông sản / nhóm</dt><dd>{lot.cropName} / {lot.categoryName}</dd></div><div><dt className="text-slate-500">Nhà cung cấp</dt><dd>{lot.supplierName}</dd></div><div><dt className="text-slate-500">Vùng trồng</dt><dd>{lot.origin}</dd></div><div><dt className="text-slate-500">Địa phương</dt><dd>{[lot.ward, lot.district, lot.province].filter(Boolean).join(', ') || 'Chưa có thông tin'}</dd></div><div><dt className="text-slate-500">Ngày thu hoạch</dt><dd>{date(lot.harvestDate)}</dd></div><div><dt className="text-slate-500">Hạn sử dụng</dt><dd>{date(lot.expiryDate)}</dd></div><div><dt className="text-slate-500">Tồn khả dụng hiện tại</dt><dd className="font-semibold">{weight(lot.weightKg)} kg</dd></div><div><dt className="text-slate-500">Giá bán / 100 kg</dt><dd className="text-xl font-bold text-emerald-700">{lot.pricePer100Kg == null ? 'Chưa công bố giá' : money(lot.pricePer100Kg)}</dd></div></dl></div>
      </section>
      <div className="dist-lot-qr"><ProductBatchQrCodeCard key={lot.batchId} batchId={lot.batchId} loadQrCode={getDistributorLotQrCode} /></div>
      <div className="dist-lot-attributes grid gap-5 md:grid-cols-2"><section className={panel}><h2 className="font-bold">Kiểm định chất lượng</h2><dl className="mt-4 space-y-3 text-sm"><div><dt className="text-slate-500">Hạng chất lượng</dt><dd>{lot.qualityGrade ?? 'Chưa có thông tin'}</dd></div><div><dt className="text-slate-500">Kết quả QC mới nhất</dt><dd>{lot.qcResult === 'PASS' ? 'Đạt' : lot.qcResult === 'FAIL' ? 'Không đạt' : 'Chưa hoàn tất'}</dd></div><div><dt className="text-slate-500">Tiêu chuẩn kiểm định áp dụng</dt><dd>{lot.inspectionStandardName ?? 'Chưa có thông tin'}{lot.inspectionStandardName && lot.inspectionStandardVersionNo != null && ` · Phiên bản ${lot.inspectionStandardVersionNo}`}</dd></div><div><dt className="text-slate-500">Thời điểm hoàn tất QC</dt><dd>{lot.qcCompletedAt ? timestamp(lot.qcCompletedAt) : 'Chưa có thông tin'}</dd></div></dl></section>
      <section className={panel}><h2 className="font-bold">Quy cách và điều kiện bảo quản</h2><dl className="mt-4 space-y-3 text-sm"><div><dt className="text-slate-500">Đóng gói</dt><dd>{lot.packagingType ?? 'Chưa có thông tin'}{lot.packageCount != null && ` · ${lot.packageCount} kiện`}{lot.packageUnitWeightKg != null && ` · ${weight(lot.packageUnitWeightKg)} kg/kiện`}</dd></div><div><dt className="text-slate-500">Nhiệt độ dự kiến</dt><dd>{range(lot.minTempC, lot.maxTempC, '°C')}</dd></div><div><dt className="text-slate-500">Độ ẩm dự kiến</dt><dd>{range(lot.minHumidityPct, lot.maxHumidityPct, '%')}</dd></div></dl></section></div>
      <section className={`${panel} space-y-3`}>{lot.canPurchase ? <><QuantitySelector available={lot.weightKg} pricePer100Kg={lot.pricePer100Kg ?? 0} value={quantity} onChange={requestedWeightKg => { setQuantities(current => ({ ...current, [lot.batchId]: requestedWeightKg })); if (isSelected) setSelectedLots?.(current => current.map(item => item.batchId === lot.batchId ? { ...lot, wholeLotPrice: 0, requestedWeightKg } : item)) }}/><p className="text-sm text-slate-600">Mua theo kg. Giữ chỗ khi gửi đơn thành công; giá và tồn được kiểm tra lại trước khi đặt.</p><button onClick={choose} disabled={!isSelected && selected.length >= 20} className={primary}>{isSelected ? 'Bỏ chọn lô hàng' : 'Thêm khối lượng vào giỏ'}</button>{selected.length > 0 && <Link className="block text-sm font-semibold text-emerald-700" to={ROUTES.DISTRIBUTOR_CART}>Xem giỏ lô hàng ({selected.length})</Link>}</> : <p role="status" className="text-sm text-amber-800">Lô hiện không còn khả dụng để đặt mua. Bạn vẫn xem được nguồn gốc lô thuộc đơn của mình.</p>}</section>
    </div>}
    </DistributorFade>
    <DistributorFloatingCartBar selectedLots={selected} />
  </div>
}
