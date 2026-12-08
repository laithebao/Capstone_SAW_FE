import { useEffect, useState } from 'react'
import { previewSupplyContract } from '@/services/supplyContractService'
import { getAuthErrorMessage } from '@/services/authService'
import type { CreateSupplyContractRequest } from '@/types/supplyContract'
import ContractDocument from './ContractDocument'

export default function ContractPreview({ request }: { request: CreateSupplyContractRequest }) {
  const serialized = JSON.stringify(request)
  const ready = !!request.startDate && !!request.endDate && request.endDate >= request.startDate
  const [result, setResult] = useState({ key: '', content: '', error: '', loading: false })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!ready) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setResult(previous => ({ ...previous, key: serialized, error: '', loading: true }))
      void previewSupplyContract(JSON.parse(serialized), controller.signal).then(content => {
        if (!controller.signal.aborted) setResult({ key: serialized, content, error: '', loading: false })
      }).catch(error => {
        if (!controller.signal.aborted) setResult(previous => ({ ...previous, key: serialized, error: getAuthErrorMessage(error, 'Không tải được bản xem trước. Vui lòng thử lại.'), loading: false }))
      })
    }, 150)
    return () => { clearTimeout(timer); controller.abort() }
  }, [serialized, ready, attempt])
  const current = ready && result.key === serialized ? result : null
  return <section aria-label="Xem trước hợp đồng" className="min-w-0 bg-slate-100/70 p-4 sm:p-6 lg:col-start-1 lg:row-start-1">
    <h3 className="mb-3 text-sm font-semibold text-slate-600">Xem trước hợp đồng {ready && (!current || current.loading) ? '· Đang cập nhật...' : ''}</h3>
    {current?.error && <p role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{current.error} <button type="button" onClick={() => setAttempt(value => value + 1)} className="font-semibold underline">Thử lại</button></p>}
    {result.content ? <ContractDocument content={result.content}/> : <p className="rounded-xl bg-white p-8 text-sm text-slate-500">Đang tải mẫu hợp đồng…</p>}
  </section>
}
