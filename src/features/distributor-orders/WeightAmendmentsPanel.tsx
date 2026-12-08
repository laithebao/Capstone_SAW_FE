import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient } from '@/services/apiClient'
import { getAuthErrorMessage } from '@/services/authService'
import type { ApiResponse } from '@/types/api'
import { useBackgroundRefresh } from '@/hooks/useBackgroundRefresh'
import { money, weight, timestamp, panel, primary } from './format'

interface Amendment {
  id: number; stockAdjustmentId: number; orderDetailId: number; productName: string
  originalAgreedWeightKg: number; previousWeightKg: number; fulfillableWeightKg: number
  agreedPricePer100Kg: number; previousLineTotal: number; proposedLineTotal: number; lossPercent: number
  state: string; reason: string; createdAt: string; respondedAt: string | null; responseReason: string | null
}
const labels: Record<string, string> = { PENDING_CUSTOMER: 'Chờ khách phản hồi', ACCEPTED: 'Đã đồng ý', DECLINED: 'Đã từ chối', SUPERSEDED: 'Đã có quyết định mới', AUTO_CANCELLED: 'Đã hủy theo ngưỡng hao hụt' }
export default function WeightAmendmentsPanel({ orderId, onChanged, readOnly = false }: { orderId: number; onChanged?: () => void; readOnly?: boolean }) {
  const [rows, setRows] = useState<Amendment[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(''), [success, setSuccess] = useState('')
  const [pending, setPending] = useState<{ row: Amendment; decision: 'ACCEPT' | 'DECLINE' } | null>(null)
  const [reason, setReason] = useState(''), [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null), sending = useRef(false), operation = useRef({ payload: '', id: '' })
  const load = useCallback(async (signal?: AbortSignal) => {
    try { const result = await apiClient.get<ApiResponse<Amendment[]>>(`/orders/${orderId}/weight-amendments`, { signal }); if (!signal?.aborted) { setRows(result.data.data); setError('') } }
    catch (cause) { if (!signal?.aborted) setError(getAuthErrorMessage(cause, 'Không tải được lịch sử điều chỉnh khối lượng.')) }
    finally { if (!signal?.aborted) setLoading(false) }
  }, [orderId])
  useEffect(() => { const controller = new AbortController(); const timer = window.setTimeout(() => void load(controller.signal), 0); return () => { window.clearTimeout(timer); controller.abort() } }, [load])
  useBackgroundRefresh(signal => load(signal), !loading && !pending && !busy, orderId)
  useEffect(() => { if (pending) dialog.current?.showModal(); else dialog.current?.close() }, [pending])
  async function respond(event: React.FormEvent) {
    event.preventDefault()
    if (!pending || sending.current) return
    sending.current = true; setBusy(true); setError(''); setSuccess('')
    const value = { decision: pending.decision, expectedWeightKg: pending.row.fulfillableWeightKg, reason: reason.trim() || null }
    const payload = JSON.stringify({ proposal: pending.row.id, ...value })
    if (operation.current.payload !== payload) operation.current = { payload, id: crypto.randomUUID() }
    try {
      const result = await apiClient.post<ApiResponse<Amendment[]>>(`/orders/${orderId}/weight-amendments/${pending.row.id}/respond`, { ...value, requestId: operation.current.id })
      setRows(result.data.data); setPending(null); setSuccess(pending.decision === 'ACCEPT' ? 'Đã đồng ý điều chỉnh, giữ nguyên đơn giá đã thỏa thuận.' : 'Đã từ chối đề xuất và hủy toàn đơn chưa xuất.'); onChanged?.()
    } catch (cause) { setError(getAuthErrorMessage(cause, 'Chưa xác định kết quả. Tải lại đơn trước khi thử lại; lý do được giữ nguyên.')) }
    finally { sending.current = false; setBusy(false) }
  }
  if (!loading && !error && !rows.length) return null
  return <section className={panel} aria-busy={loading}><h2 className="text-lg font-bold">Điều chỉnh khối lượng sau kiểm đếm</h2>
    {loading && <p role="status" className="mt-3">Đang tải lịch sử điều chỉnh…</p>}
    {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-rose-800">{error} <button type="button" className="underline" onClick={() => void load()}>Tải lại</button></p>}
    {success && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-emerald-800">{success}</p>}
    <div className="mt-4 space-y-4">{rows.map(row => <article key={row.id} className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-semibold">{row.productName}</h3><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{labels[row.state] ?? 'Cần kiểm tra'}</span></div>
      <p className="mt-2 text-xs text-slate-500">Kiểm đếm đã được kho duyệt · {timestamp(row.createdAt)}</p>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div><dt className="text-slate-500">Khối lượng thỏa thuận ban đầu</dt><dd className="font-semibold">{weight(row.originalAgreedWeightKg)} kg</dd></div>
        <div><dt className="text-slate-500">Khối lượng có thể giao</dt><dd className="font-semibold">{weight(row.fulfillableWeightKg)} kg</dd></div>
        <div><dt className="text-slate-500">Hao hụt so với ban đầu</dt><dd>{weight(row.lossPercent)}%</dd></div>
        <div><dt className="text-slate-500">Đơn giá giữ nguyên</dt><dd>{money(row.agreedPricePer100Kg)}/100 kg</dd></div>
        <div><dt className="text-slate-500">Thành tiền trước điều chỉnh</dt><dd>{money(row.previousLineTotal)}</dd></div>
        {row.state === 'AUTO_CANCELLED' ? <div><dt className="text-slate-500">Kết quả</dt><dd className="font-semibold text-rose-800">Hủy nghĩa vụ chưa xuất; không có đề xuất giá mới</dd></div> : <div><dt className="text-slate-500">{row.state === 'PENDING_CUSTOMER' ? 'Thành tiền đề xuất' : 'Thành tiền theo điều chỉnh'}</dt><dd className="font-semibold text-emerald-800">{money(row.proposedLineTotal)}</dd></div>}
      </dl>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm">Lý do: {row.reason}</p>
      {row.state === 'AUTO_CANCELLED' && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">SAW xin lỗi vì không thể tiếp tục giao theo thỏa thuận. Toàn đơn chưa xuất được hủy theo chính sách hao hụt từ 50%. Các bên đối soát thanh toán bên ngoài hệ thống.</p>}
      {row.responseReason && <p className="mt-2 text-sm">Phản hồi: {row.responseReason}</p>}
      {row.respondedAt && <p className="mt-2 text-xs text-slate-500">Ghi nhận: {timestamp(row.respondedAt)}</p>}
      {row.state === 'PENDING_CUSTOMER' && <><p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Chỉ áp dụng sau khi khách đồng ý. Kho tạm dừng soạn/xuất đơn; không áp dụng lại mức mua tối thiểu cho phần điều chỉnh này.</p>{!readOnly && <div className="mt-3 flex flex-wrap justify-end gap-3"><button className="rounded-lg border border-rose-300 px-4 py-2 text-rose-700" onClick={() => { setReason(''); setPending({ row, decision: 'DECLINE' }) }}>Từ chối và hủy đơn</button><button className={primary} onClick={() => { setReason(''); setPending({ row, decision: 'ACCEPT' }) }}>Đồng ý khối lượng và thành tiền</button></div>}</>}
    </article>)}</div>
    <dialog ref={dialog} onCancel={event => { if (busy) event.preventDefault(); else setPending(null) }} className="m-auto w-[min(95vw,560px)] rounded-2xl p-6 shadow-xl backdrop:bg-black/40">
      {pending && <form onSubmit={event => void respond(event)} className="space-y-4"><h3 className="text-xl font-bold">{pending.decision === 'ACCEPT' ? 'Đồng ý đề xuất điều chỉnh?' : 'Từ chối và hủy toàn đơn?'}</h3>
        <p className="text-sm">{pending.decision === 'ACCEPT' ? `${weight(pending.row.fulfillableWeightKg)} kg · ${money(pending.row.agreedPricePer100Kg)}/100 kg · thành tiền ${money(pending.row.proposedLineTotal)}. Đơn giá không thay đổi.` : 'Theo chính sách đã xác nhận, từ chối đề xuất sẽ hủy toàn đơn chưa xuất và giải phóng phần giữ hàng. Không tự thực hiện hoàn tiền.'}</p>
        <label className="block text-sm">Lý do / ghi chú{pending.decision === 'DECLINE' ? ' *' : ''}<textarea required={pending.decision === 'DECLINE'} maxLength={1000} disabled={busy} value={reason} onChange={event => setReason(event.target.value)} rows={3} className="mt-2 w-full rounded-lg border border-slate-300 p-3" /></label>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="flex justify-end gap-3"><button type="button" disabled={busy} className="rounded-lg border px-4 py-2" onClick={() => setPending(null)}>Quay lại</button><button disabled={busy || (pending.decision === 'DECLINE' && !reason.trim())} className={primary}>{busy ? 'Đang ghi nhận…' : 'Xác nhận phản hồi'}</button></div>
      </form>}
    </dialog>
  </section>
}
