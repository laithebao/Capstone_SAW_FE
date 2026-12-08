import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ClipboardList, RefreshCw } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router'
import { ROUTES } from '@/constants/routes'
import { getWarehouseDistributorOrder } from '@/services/inventoryService'
import { getAuthErrorMessage } from '@/services/authService'
import type { WarehouseDistributorOrderDetail } from '@/types/warehouseOrder'
import { date, money, orderStatuses, panel, timestamp, weight } from '@/features/distributor-orders/format'
import { useBackgroundRefresh } from '@/hooks/useBackgroundRefresh'
import OrderStatusBadge from '@/features/warehouse-orders/OrderStatusBadge'
import OrderDeliveryEvidence from '@/features/warehouse-orders/OrderDeliveryEvidence'
import WeightAmendmentsPanel from '@/features/distributor-orders/WeightAmendmentsPanel'

export default function WarehouseOrderDetailPage() {
  const id = Number(useParams().id), location = useLocation()
  const [order, setOrder] = useState<WarehouseDistributorOrderDetail | null>(null)
  const [loading, setLoading] = useState(true), [error, setError] = useState('')
  const version = useRef(0)
  const load = useCallback(async (signal?: AbortSignal, background = false) => {
    const request = ++version.current
    if (!background) { setLoading(true); setError('') }
    try {
      if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Mã đơn hàng không hợp lệ.')
      const data = await getWarehouseDistributorOrder(id, signal)
      if (!signal?.aborted && request === version.current) { setOrder(data); setError('') }
    } catch (cause) { if (!signal?.aborted && request === version.current) setError(getAuthErrorMessage(cause, 'Không tải được chi tiết đơn hàng.')) }
    finally { if (!signal?.aborted && request === version.current) setLoading(false) }
  }, [id])
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => void load(controller.signal), 0)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [load])
  useBackgroundRefresh(signal => load(signal, true), !loading && !!order && !error, id)
  return <div className="mx-auto max-w-[1300px] space-y-5 p-4 sm:p-7">
    <Link className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700" to={ROUTES.WAREHOUSE_ORDER_MANAGEMENT + location.search}><ArrowLeft size={16} /> Quản lý đơn hàng</Link>
    <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-emerald-700">Điều hành kho / Chi tiết đơn hàng</p><h1 className="mt-2 flex items-center gap-2 text-2xl font-bold"><ClipboardList className="text-emerald-700" /> {order?.id === id ? order.orderCode : 'Chi tiết đơn hàng'}</h1></div><button type="button" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold" disabled={loading} onClick={() => void load()}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Làm mới</button></header>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error} <button type="button" className="font-semibold underline" onClick={() => void load()}>Thử lại</button></p>}
    {loading ? <p role="status" className={`${panel} text-sm text-slate-500`}>Đang tải chi tiết đơn hàng...</p> : order?.id === id && <>
      <section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold">Thông tin đơn hàng và giao nhận</h2><OrderStatusBadge status={order.status} /></div>
        <dl className="mt-5 grid gap-x-8 gap-y-5 text-sm sm:grid-cols-2 lg:grid-cols-3">{[
          ['Nhà phân phối', order.distributorName], ['Mã nhà phân phối', order.distributorCode || 'Chưa ghi nhận'], ['Người nhận', order.receiverName || 'Chưa ghi nhận'],
          ['Địa chỉ giao hàng', order.deliveryAddress], ['Số điện thoại', order.contactPhone || 'Chưa ghi nhận'], ['Ngày đặt', timestamp(order.createdAt)],
          ['Ngày giao dự kiến', order.expectedDeliveryDate ? date(order.expectedDeliveryDate) : 'Chưa ghi nhận'], ['Thời điểm duyệt', order.approvedAt ? timestamp(order.approvedAt) : 'Chưa ghi nhận'], ['Xác nhận nhận hàng', order.receivedAt ? timestamp(order.receivedAt) : 'Chưa xác nhận'],
        ].map(([label, value]) => <div key={label}><dt className="text-slate-500">{label}</dt><dd className="mt-1 break-words font-medium">{value || 'Chưa ghi nhận'}</dd></div>)}</dl>
        {order.orderNote && <p className="mt-5 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm"><strong>Ghi chú: </strong>{order.orderNote}</p>}
        {order.cancellationReason && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-rose-50 p-3 text-sm text-rose-800"><strong>Lý do hủy đơn: </strong>{order.cancellationReason}</p>}
        {order.rejectionReason && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><strong>Lý do từ chối duyệt: </strong>{order.rejectionReason}</p>}
      </section>
      <section className={panel}><h2 className="font-bold">Các lô trong đơn hàng</h2><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="border-b border-slate-200 text-xs text-slate-500"><tr>{['Lô hàng / Sản phẩm', 'Khối lượng đặt', 'Khối lượng duyệt', 'Thành tiền / đơn giá'].map(label => <th key={label} className="px-3 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{order.lines.map(line => <tr key={line.orderDetailId}><td className="px-3 py-4"><strong>{line.productName}</strong><p className="mt-1 font-mono text-xs text-slate-500">{line.batchCode || 'Chưa ghi nhận'}</p></td><td className="px-3 py-4">{weight(line.requestedWeightKg)} kg</td><td className="px-3 py-4">{line.approvedWeightKg > 0 ? `${weight(line.approvedWeightKg)} kg` : 'Chưa duyệt'}</td><td className="px-3 py-4 font-semibold">{money(line.unitPrice)}{line.agreedPricePer100Kg != null && <p className="mt-1 text-xs font-normal text-slate-500">{money(line.agreedPricePer100Kg)}/100 kg</p>}</td></tr>)}</tbody></table></div><div className="mt-4 border-t border-slate-100 pt-4 text-right"><p className="text-sm text-slate-500">Tổng giá trị đơn hàng</p><strong className="mt-1 block text-xl text-emerald-800">{money(order.totalAmount)}</strong></div></section>
      <WeightAmendmentsPanel orderId={id} readOnly /><OrderDeliveryEvidence key={order.id} orderId={order.id} />
      {!!order.adjustments?.length && <section className={panel}><h2 className="font-bold">Điều chỉnh tồn liên quan</h2><div className="mt-3 flex flex-wrap gap-3">{order.adjustments.map(adjustment => <Link key={adjustment.id} to={ROUTES.WAREHOUSE_STOCK_ADJUSTMENT_DETAIL.replace(':id', String(adjustment.id))} className="rounded-lg border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50">{adjustment.code} · Xem chi tiết</Link>)}</div></section>}
      <section className={panel}><h2 className="font-bold">Tiến trình xử lý đơn hàng</h2>{order.history?.length ? <ol className="mt-5 space-y-5">{order.history.map((event, index) => <li key={`${event.changedAt}-${index}`} className="border-l-2 border-emerald-200 pl-4"><p className="text-sm font-semibold">{orderStatuses[event.newStatus] ?? event.newStatus}</p><p className="mt-1 text-xs text-slate-500">{timestamp(event.changedAt)}{event.actorName ? ` · ${event.actorName}` : ''}</p>{event.reason && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{event.reason}</p>}</li>)}</ol> : <p className="mt-3 text-sm text-slate-500">Chưa có lịch sử xử lý được ghi nhận.</p>}</section>
    </>}
  </div>
}
