import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronRight, ClipboardList, RefreshCw, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { ROUTES } from '@/constants/routes'
import { getWarehouseDistributorOrders } from '@/services/inventoryService'
import { getAuthErrorMessage } from '@/services/authService'
import type { WarehouseDistributorOrderPage } from '@/types/warehouseOrder'
import { date, field, money, orderStatuses, panel } from '@/features/distributor-orders/format'
import { useBackgroundRefresh } from '@/hooks/useBackgroundRefresh'
import OrderStatusBadge from '@/features/warehouse-orders/OrderStatusBadge'

const statuses = { ...orderStatuses, PREPARED: 'Sẵn sàng xuất kho' }
export default function WarehouseOrderManagementPage() {
  const [params, setParams] = useSearchParams()
  const search = (params.get('search') ?? '').slice(0, 200), rawStatus = params.get('status') ?? ''
  const status = Object.hasOwn(statuses, rawStatus) ? rawStatus : ''
  const page = Math.min(1000, Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1))
  const [draft, setDraft] = useState({ query: search, text: search }), [data, setData] = useState<WarehouseDistributorOrderPage | null>(null)
  const draftText = draft.query === search ? draft.text : search
  const [loading, setLoading] = useState(true), [error, setError] = useState('')
  const version = useRef(0)
  const load = useCallback(async (signal?: AbortSignal, background = false) => {
    const request = ++version.current
    if (!background) { setLoading(true); setError('') }
    try {
      const result = await getWarehouseDistributorOrders(status, page, 20, signal, search)
      if (!signal?.aborted && request === version.current) { setData(result); setError('') }
    } catch (cause) { if (!signal?.aborted && request === version.current) setError(getAuthErrorMessage(cause, 'Không tải được danh sách đơn hàng.')) }
    finally { if (!signal?.aborted && request === version.current) setLoading(false) }
  }, [search, status, page])
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => void load(controller.signal), 0)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [load])
  useBackgroundRefresh(signal => load(signal, true), !loading, `${search}:${status}:${page}`)
  function update(next: { search?: string; status?: string; page?: number }) {
    const result = new URLSearchParams()
    const term = next.search ?? search, state = next.status ?? status, index = next.page ?? 1
    if (term) result.set('search', term)
    if (state) result.set('status', state)
    if (index > 1) result.set('page', String(index))
    setParams(result)
  }
  function submit(event: FormEvent) { event.preventDefault(); update({ search: draftText.trim() }) }
  const query = params.toString() ? `?${params.toString()}` : ''
  return <div className="mx-auto max-w-[1500px] space-y-6 p-4 sm:p-7">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wide text-emerald-700">Điều hành kho / Đơn hàng</p><h1 className="mt-2 flex items-center gap-3 text-2xl font-bold text-slate-900"><ClipboardList className="text-emerald-700" /> Quản lý đơn hàng</h1><p className="mt-2 text-sm text-slate-500">Theo dõi đơn hàng, thông tin giao nhận và bằng chứng Nhà phân phối gửi lên.</p></div><button type="button" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold" disabled={loading} onClick={() => void load()}><RefreshCw size={17} className={loading ? 'animate-spin' : ''} /> Làm mới</button></header>
    <section className={panel} aria-label="Bộ lọc đơn hàng"><form onSubmit={submit} className="flex flex-wrap items-end gap-3"><label className="min-w-56 flex-1 text-sm font-semibold">Tìm đơn hàng<input className={`${field} mt-2`} aria-label="Tìm mã đơn hoặc nhà phân phối" value={draftText} maxLength={200} onChange={event => setDraft({ query: search, text: event.target.value })} placeholder="Mã đơn hoặc tên nhà phân phối..." /></label><label className="min-w-52 text-sm font-semibold">Trạng thái<select className={`${field} mt-2`} value={status} onChange={event => update({ status: event.target.value, search: draftText.trim() })}><option value="">Tất cả trạng thái</option>{Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><button type="submit" className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white"><Search size={17} /> Tìm kiếm</button>{(search || status) && <button type="button" className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm" onClick={() => { setDraft({ query: '', text: '' }); setParams({}) }}>Xóa bộ lọc</button>}</form></section>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error} <button type="button" className="font-semibold underline" onClick={() => void load()}>Thử lại</button></p>}
    <section className={`${panel} overflow-hidden`} aria-busy={loading}><div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-bold">Danh sách đơn hàng</h2><span className="text-sm text-slate-500">{data?.totalCount ?? 0} đơn hàng</span></div>
      {loading ? <p role="status" className="py-10 text-center text-sm text-slate-500">Đang tải đơn hàng...</p> : !data?.items.length ? <div className="rounded-xl bg-slate-50 px-4 py-12 text-center text-sm text-slate-500">Không có đơn hàng phù hợp.</div>
        : <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-500"><tr>{['Mã đơn', 'Nhà phân phối', 'Ngày tạo', 'Số lô', 'Tổng giá trị', 'Trạng thái', ''].map((label, index) => <th key={index} className="px-3 py-3 font-semibold">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{data.items.map(order => <tr key={order.id} className="hover:bg-emerald-50/40"><td className="px-3 py-4"><Link className="font-mono font-semibold text-emerald-700 hover:underline" to={ROUTES.WAREHOUSE_ORDER_DETAIL.replace(':id', String(order.id)) + query}>{order.orderCode}</Link></td><td className="max-w-64 px-3 py-4">{order.distributorName || 'Chưa ghi nhận'}</td><td className="whitespace-nowrap px-3 py-4">{date(order.createdAt)}</td><td className="px-3 py-4">{order.lineCount}</td><td className="whitespace-nowrap px-3 py-4 font-semibold">{money(order.totalAmount)}</td><td className="px-3 py-4"><OrderStatusBadge status={order.status} /></td><td className="px-3 py-4"><Link aria-label={`Xem chi tiết đơn ${order.orderCode}`} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-200 px-3 py-2 font-semibold text-emerald-700 hover:bg-emerald-50" to={ROUTES.WAREHOUSE_ORDER_DETAIL.replace(':id', String(order.id)) + query}>Chi tiết <ChevronRight size={16} /></Link></td></tr>)}</tbody></table></div>}
      <div className="mt-5 flex items-center justify-between gap-3 text-sm"><span className="text-slate-500">Trang {page}/{Math.max(1, Math.ceil((data?.totalCount ?? 0) / 20))}</span><div className="flex gap-2"><button type="button" disabled={loading || page <= 1} className="rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40" onClick={() => update({ page: page - 1 })}>Trước</button><button type="button" disabled={loading || page * 20 >= (data?.totalCount ?? 0)} className="rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40" onClick={() => update({ page: page + 1 })}>Sau</button></div></div>
    </section>
  </div>
}
