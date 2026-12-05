import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Images, Maximize2, RefreshCw, X } from 'lucide-react'
import { getDeliveryRefusalImage, getDeliveryRefusalReports } from '@/services/deliveryRefusalService'
import { getAuthErrorMessage } from '@/services/authService'
import type { DeliveryRefusalEvidence, DeliveryRefusalReport } from '@/types/deliveryRefusal'
import { panel, timestamp, weight } from '@/features/distributor-orders/format'
import { useBackgroundRefresh } from '@/hooks/useBackgroundRefresh'
import './order-evidence.css'

function EvidenceImage({ image }: { image: DeliveryRefusalEvidence }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState(''), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl = ''
    void getDeliveryRefusalImage(image.url, controller.signal).then(blob => {
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(blob); setUrl(objectUrl)
    }).catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [image.url, attempt])
  return <figure className="min-w-0 rounded-xl border border-slate-200 bg-white p-2">
    {failed ? <div className="flex h-40 flex-col items-center justify-center gap-2 text-xs text-slate-600"><span>Không tải được ảnh.</span><button type="button" className="font-semibold text-emerald-700 underline" onClick={() => { setFailed(false); setUrl(''); setAttempt(value => value + 1) }}>Thử tải lại</button></div>
      : url ? <button type="button" className="group relative block w-full rounded-lg focus-visible:outline-2 focus-visible:outline-emerald-600" aria-label={`Xem ảnh bằng chứng ${image.fileName}`} onClick={() => dialog.current?.showModal()}>
        <img src={url} alt={image.fileName} className="h-40 w-full rounded-lg bg-slate-50 object-contain" onError={() => setFailed(true)} />
        <span className="absolute bottom-2 right-2 rounded-lg bg-white/95 p-2 text-emerald-800 shadow"><Maximize2 size={16} /></span>
      </button> : <p role="status" className="flex h-40 items-center justify-center text-xs text-slate-500">Đang tải ảnh...</p>}
    <figcaption className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate" title={image.fileName}>{image.fileName}</span>{url && !failed && <a href={url} download={image.fileName} aria-label={`Tải ảnh ${image.fileName}`} className="shrink-0 rounded-lg p-2 text-emerald-700 hover:bg-emerald-50"><Download size={16} /></a>}</figcaption>
    <dialog ref={dialog} className="warehouse-evidence-dialog" aria-label={`Ảnh bằng chứng: ${image.fileName}`}>
      <header><span>{image.fileName}</span><button type="button" aria-label="Đóng ảnh bằng chứng" onClick={() => dialog.current?.close()}><X size={22} /></button></header>
      {url && <img src={url} alt={image.fileName} />}
      <footer>{url && <a href={url} download={image.fileName}><Download size={17} /> Tải ảnh gốc</a>}</footer>
    </dialog>
  </figure>
}

export default function OrderDeliveryEvidence({ orderId }: { orderId: number }) {
  const [reports, setReports] = useState<DeliveryRefusalReport[]>([])
  const [loading, setLoading] = useState(true), [error, setError] = useState('')
  const version = useRef(0)
  const load = useCallback(async (signal?: AbortSignal, background = false) => {
    const request = ++version.current
    if (!background) setLoading(true)
    try {
      const data = await getDeliveryRefusalReports(orderId, signal)
      if (!signal?.aborted && request === version.current) { setReports(data); setError('') }
    } catch (cause) { if (!signal?.aborted && request === version.current) setError(getAuthErrorMessage(cause, 'Không tải được thông tin bằng chứng.')) }
    finally { if (!signal?.aborted && request === version.current) setLoading(false) }
  }, [orderId])
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => void load(controller.signal), 0)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [load])
  useBackgroundRefresh(signal => load(signal, true), !loading, orderId)
  return <section className={panel} aria-labelledby="warehouse-evidence-title">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="warehouse-evidence-title" className="flex items-center gap-2 font-bold"><Images size={19} className="text-emerald-700" /> Phản hồi nhận hàng và ảnh bằng chứng</h2><p className="mt-1 text-sm text-slate-500">Lý do và hình ảnh Nhà phân phối gửi khi từ chối nhận các lô hàng.</p></div><button type="button" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold" disabled={loading} onClick={() => void load()}><RefreshCw size={15} /> Cập nhật bằng chứng</button></div>
    {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {loading && !reports.length ? <p role="status" className="mt-4 text-sm text-slate-500">Đang tải bằng chứng...</p>
      : !error && !reports.length ? <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Đơn hàng chưa có báo cáo từ chối nhận hàng kèm ảnh bằng chứng.</p>
        : <div className="mt-5 space-y-5">{reports.map(report => <article key={report.requestId} className="rounded-xl border border-rose-100 bg-rose-50/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-rose-900">Nhà phân phối từ chối nhận hàng</h3><time className="text-xs text-slate-500">{timestamp(report.createdAt)}</time></div>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm"><strong>Lý do: </strong>{report.reason}</p>
          <div className="mt-3 flex flex-wrap gap-2">{report.lots.map(lot => <span key={lot.batchId} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><strong>{lot.batchCode}</strong> · {lot.productName} · {weight(lot.weightKg)} kg</span>)}</div>
          <p className="mt-4 text-sm font-semibold">Ảnh bằng chứng ({report.images.length})</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{report.images.map(image => <EvidenceImage key={image.id} image={image} />)}</div>
        </article>)}</div>}
  </section>
}
