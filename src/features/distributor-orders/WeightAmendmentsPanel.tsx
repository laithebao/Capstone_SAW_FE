import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient } from '@/services/apiClient'
import { getAuthErrorMessage } from '@/services/authService'
import type { ApiResponse } from '@/types/api'
import { useBackgroundRefresh } from '@/hooks/useBackgroundRefresh'
import { money, weight, timestamp, panel, primary } from './format'
interface Amendment { id: number; productName: string; previousWeightKg: number; fulfillableWeightKg: number; agreedPricePer100Kg: number; previousLineTotal: number; proposedLineTotal: number; state: string; reason: string; createdAt: string }
interface ReviewLine { lineId: number; productName: string; originalWeightKg: number; weightKg: number; pricePer100Kg: number; lineTotal: number; isCancelled: boolean; reason: string | null; amendmentId: number | null }
interface Review { version: number; needsConfirmation: boolean; totalAmount: number; status: string; lines: ReviewLine[] }
const labels: Record<string, string> = { PENDING_CUSTOMER: 'Chờ xác nhận toàn đơn', ACCEPTED: 'Đã đồng ý', DECLINED: 'Đã bỏ dòng hàng', SUPERSEDED: 'Đã có kết quả mới', AUTO_CANCELLED: 'Dòng hàng đã hủy theo ngưỡng hao hụt' }
export default function WeightAmendmentsPanel({ orderId, onChanged, readOnly = false }: { orderId: number; onChanged?: () => void; readOnly?: boolean }) {
  const [rows, setRows] = useState<Amendment[]>([]), [view, setView] = useState<Review | null>(null)
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [success, setSuccess] = useState('')
  const [open, setOpen] = useState(false), [choices, setChoices] = useState<Record<number, 'KEEP' | 'REMOVE'>>({})
  const [cancelAll, setCancelAll] = useState(false), [reason, setReason] = useState(''), [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null), sending = useRef(false), operation = useRef({ payload: '', id: '' })
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const [history, review] = await Promise.all([apiClient.get<ApiResponse<Amendment[]>>(`/orders/${orderId}/weight-amendments`, { signal }), apiClient.get<ApiResponse<Review>>(`/orders/${orderId}/weight-amendments/review`, { signal })])
      if (!signal?.aborted) { setRows(history.data.data); setView(review.data.data); setError('') }
    } catch (cause) { if (!signal?.aborted) setError(getAuthErrorMessage(cause, 'Không tải được điều chỉnh đơn hàng.')) }
    finally { if (!signal?.aborted) setLoading(false) }
  }, [orderId])
  useEffect(() => { const c = new AbortController(); const t = window.setTimeout(() => void load(c.signal), 0); return () => { window.clearTimeout(t); c.abort() } }, [load])
  useBackgroundRefresh(signal => load(signal), !loading && !open && !busy, orderId)
  useEffect(() => { if (open) dialog.current?.showModal(); else dialog.current?.close() }, [open])
  const active = view?.lines.filter(l => !l.isCancelled) ?? []
  const removed = cancelAll || active.some(l => choices[l.lineId] === 'REMOVE')
  const previewTotal = cancelAll ? 0 : active.filter(l => choices[l.lineId] !== 'REMOVE').reduce((sum, l) => sum + l.lineTotal, 0)
  async function respond(event: React.FormEvent) {
    event.preventDefault()
    if (!view || sending.current || removed && !reason.trim()) return
    sending.current = true; setBusy(true); setError(''); setSuccess('')
    const value = { expectedVersion: view.version, cancelOrder: cancelAll, lines: active.map(l => ({ lineId: l.lineId, decision: choices[l.lineId] ?? 'KEEP' })), reason: reason.trim() || null }
    const payload = JSON.stringify({ orderId, ...value })
    if (operation.current.payload !== payload) operation.current = { payload, id: crypto.randomUUID() }
    try {
      const result = await apiClient.post<ApiResponse<Review>>(`/orders/${orderId}/weight-amendments/respond`, { ...value, requestId: operation.current.id })
      setView(result.data.data); setOpen(false); setSuccess('Đã ghi nhận lựa chọn cho toàn đơn.'); await load(); onChanged?.()
    } catch (cause) { setError(getAuthErrorMessage(cause, 'Chưa xác định kết quả. Kiểm tra lại trước khi thử lại.')) }
    finally { sending.current = false; setBusy(false) }
  }
  if (!loading && !error && !rows.length && !view?.needsConfirmation) return null
  return <section className={panel} aria-busy={loading}><h2 className="text-lg font-bold">Điều chỉnh các lô trong đơn</h2>
    {loading && <p role="status">Đang tải…</p>}
    {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-rose-800">{error} <button type="button" className="underline" disabled={busy || open} onClick={() => void load()}>Tải lại đơn</button></p>}
    {success && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-emerald-800">{success}</p>}
    {view?.needsConfirmation && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><p>Đơn tạm dừng để bạn xác nhận các dòng còn lại. Lô không bị ảnh hưởng được giữ nguyên; lô hao hụt từ 50% bị hủy riêng.</p>{!readOnly && <button className={`${primary} mt-3`} onClick={() => { setChoices({}); setReason(''); setCancelAll(false); setOpen(true) }}>Xem và xác nhận toàn đơn</button>}</div>}
    {view && rows.length > 0 && <div className="mt-4 space-y-2">{view.lines.map(line => <div key={line.lineId} className="rounded-lg border border-slate-200 p-3 text-sm"><strong>{line.productName}</strong><p>{line.isCancelled ? 'Đã hủy dòng hàng' : `${weight(line.weightKg)} kg · ${money(line.lineTotal)}`}</p>{line.reason && <p>{line.reason}</p>}</div>)}</div>}
    <details className="mt-4"><summary className="cursor-pointer font-semibold">Lịch sử kiểm đếm và phản hồi</summary><div className="mt-3 space-y-3">{rows.map(row => <article key={row.id} className="rounded-lg border p-3 text-sm"><strong>{row.productName} · {labels[row.state] ?? row.state}</strong><p>{weight(row.previousWeightKg)} kg → {weight(row.fulfillableWeightKg)} kg · Thành tiền: {money(row.previousLineTotal)} → {money(row.proposedLineTotal)}</p><p>{row.reason}</p><p className="text-xs text-slate-500">{timestamp(row.createdAt)}</p></article>)}</div></details>
    <dialog ref={dialog} aria-label="Xác nhận các lô còn lại" onCancel={e => { if (busy) e.preventDefault(); else setOpen(false) }} className="m-auto max-h-[90vh] w-[min(95vw,760px)] overflow-y-auto rounded-2xl p-6 shadow-xl backdrop:bg-black/40">
      {open && view && <form onSubmit={e => void respond(e)} className="space-y-4"><h3 className="text-xl font-bold">Xác nhận các lô còn lại</h3><p className="text-sm">Chọn giữ hoặc bỏ từng dòng. Kho xuất cùng lúc các dòng bạn giữ, theo khối lượng và thành tiền kho đề xuất.</p>
        <fieldset disabled={busy} className="space-y-3">{view.lines.map(line => <div key={line.lineId} className="rounded-lg border p-4"><strong>{line.productName}</strong><p className="text-sm">Ban đầu {weight(line.originalWeightKg)} kg · Còn {weight(line.weightKg)} kg · {money(line.lineTotal)}</p>{line.isCancelled ? <p className="text-sm text-rose-800">Đã hủy riêng dòng này</p> : <label className="mt-2 block text-sm">Lựa chọn<select aria-label={`Lựa chọn ${line.productName}`} disabled={cancelAll} value={choices[line.lineId] ?? 'KEEP'} onChange={e => setChoices(old => ({ ...old, [line.lineId]: e.target.value as 'KEEP' | 'REMOVE' }))} className="ml-3 rounded-lg border p-2"><option value="KEEP">Giữ dòng hàng</option><option value="REMOVE">Bỏ dòng hàng</option></select></label>}</div>)}
          <label className="flex gap-2 font-semibold text-rose-800"><input type="checkbox" checked={cancelAll} onChange={e => setCancelAll(e.target.checked)} />Hủy toàn bộ đơn còn lại</label>
          <label className="block text-sm">Lý do / ghi chú{removed ? ' *' : ''}<textarea required={removed} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} rows={3} className="mt-2 w-full rounded-lg border p-3" /></label>
        </fieldset><p className="font-semibold">Thành tiền hàng theo lựa chọn: {money(previewTotal)}</p><p className="text-xs text-slate-500">Thanh toán và hoàn tiền được các bên đối soát bên ngoài hệ thống.</p>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}<div className="flex justify-end gap-3"><button type="button" disabled={busy} className="rounded-lg border px-4 py-2" onClick={() => setOpen(false)}>Quay lại</button><button disabled={busy || removed && !reason.trim()} className={primary}>{busy ? 'Đang ghi nhận…' : 'Xác nhận toàn đơn'}</button></div>
      </form>}
    </dialog>
  </section>
}
