import { useEffect, useRef, useState } from 'react'
import { apiClient } from '@/services/apiClient'
import { getAuthErrorMessage } from '@/services/authService'
import type { ApiResponse } from '@/types/api'
import type { SupplyContractDetail } from '@/types/supplyContract'
import { formatVietnamDateTime } from '@/utils/vietnamTime'

type Receipt = { challengeId: string; maskedEmail: string; expiresAt: string; resendAfter: string }
export default function ContractConsentPanel({ contract, mode, onUpdated }: { contract: SupplyContractDetail; mode: 'warehouse' | 'supplier' | 'admin'; onUpdated: (contract: SupplyContractDetail) => void }) {
  const [consent, setConsent] = useState(false), [receipt, setReceipt] = useState<Receipt | null>(null), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [now, setNow] = useState(() => Date.now())
  const [verificationMessage, setVerificationMessage] = useState(''), [verificationCooldown, setVerificationCooldown] = useState(0)
  const guard = useRef(false), dialog = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null)
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer) }, [])
  const allowed = mode === 'warehouse' && contract.status === 'PENDING_WAREHOUSE' || mode === 'supplier' && contract.status === 'PENDING_SUPPLIER'
  const verifyEmail = async () => {
    if (guard.current) return
    guard.current = true; setBusy(true); setError(''); setVerificationMessage('')
    try {
      await apiClient.post(`/supply-contracts/${contract.id}/consent/verify-email`)
      setVerificationMessage('Đã gửi liên kết xác thực tới email tài khoản. Mở liên kết trong hộp thư (kiểm tra cả thư rác), rồi quay lại đây để xác nhận OTP hợp đồng.'); setVerificationCooldown(Date.now() + 60_000)
    } catch (cause) { setError(getAuthErrorMessage(cause, 'Không gửi được liên kết xác thực email.')) }
    finally { guard.current = false; setBusy(false) }
  }
  const send = async () => {
    if (guard.current || !consent || !contract.documentHash) return
    guard.current = true; setBusy(true); setError('')
    try {
      const response = await apiClient.post<ApiResponse<Receipt>>(`/supply-contracts/${contract.id}/consent/send`, { consent, contentHash: contract.documentHash })
      setReceipt(response.data.data); setCode(''); setNow(Date.now()); if (!dialog.current?.open) dialog.current?.showModal(); window.setTimeout(() => input.current?.focus(), 0)
    } catch (e) { setError(getAuthErrorMessage(e, 'Không gửi được mã xác nhận.')) }
    finally { guard.current = false; setBusy(false) }
  }
  const verify = async (event: React.FormEvent) => {
    event.preventDefault(); if (guard.current || !receipt || code.length !== 6) return
    guard.current = true; setBusy(true); setError('')
    try {
      const response = await apiClient.post<ApiResponse<SupplyContractDetail>>(`/supply-contracts/${contract.id}/consent/verify`, { consent, contentHash: contract.documentHash, challengeId: receipt.challengeId, code })
      setCode(''); dialog.current?.close(); onUpdated(response.data.data)
    } catch (e) { setError(getAuthErrorMessage(e, 'Không xác nhận được mã.')) }
    finally { guard.current = false; setBusy(false) }
  }
  if (contract.contractMode !== 'PREHARVEST_V2') return null
  const seconds = receipt ? Math.max(0, Math.ceil((Date.parse(receipt.expiresAt) - now) / 1000)) : 0
  const cooldown = receipt ? Math.max(0, Math.ceil((Date.parse(receipt.resendAfter) - now) / 1000)) : 0
  return <section className="space-y-4 rounded-xl border border-emerald-200 bg-white p-5 lg:col-span-2" aria-label="Xác nhận điện tử">
    <h3 className="font-bold text-slate-900">Xác nhận điện tử và phê duyệt nội bộ</h3>
    <div className="grid gap-3 sm:grid-cols-2">{(['BUYER', 'SUPPLIER'] as const).map(party => {
      const record = contract.confirmations?.find(c => c.partyType === party && c.revision === contract.revision)
      return <div key={party} className="space-y-1 rounded-lg bg-slate-50 p-4 text-sm"><p className="font-semibold">{party === 'BUYER' ? 'Đại diện Bên A' : 'Đại diện Bên B'} · {record ? 'Đã xác nhận' : 'Chưa xác nhận'}</p>{record && <><p>{record.confirmerName} · {record.representativeCapacity}</p><p>Căn cứ: {record.authorityBasis}</p><p>Email OTP · {formatVietnamDateTime(record.confirmedAt)}</p></>}</div>
    })}</div>
    <p className="text-sm text-slate-600">Phiên bản {contract.revision} · Admin: {contract.adminReviewedAt ? `${contract.adminName} · ${formatVietnamDateTime(contract.adminReviewedAt)}` : 'Chưa phê duyệt nội bộ'}</p>
    <details className="text-xs text-slate-500"><summary className="cursor-pointer">Mã kiểm tra tính toàn vẹn nội dung</summary><p className="mt-2 break-all">SHA-256: {contract.documentHash}</p></details>
    {allowed && <><label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 accent-emerald-700" checked={consent} onChange={e => setConsent(e.target.checked)}/><span>Tôi đã đọc toàn bộ phiên bản hợp đồng này, đồng ý giao kết và xác nhận có thẩm quyền đại diện theo căn cứ đã ghi trong hợp đồng.</span></label><button type="button" disabled={!consent || busy} onClick={() => void send()} className="rounded-lg bg-emerald-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Đang gửi mã...' : mode === 'warehouse' ? 'Xác nhận OTP và gửi nhà cung cấp' : 'Xác nhận hợp đồng bằng OTP'}</button></>}
    {allowed && <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"><p>Chưa xác thực email hiện tại hoặc tài khoản cũ chưa lưu bằng chứng địa chỉ email? Xác thực trước khi giao kết bằng OTP.</p><button type="button" disabled={busy || verificationCooldown > now} onClick={() => void verifyEmail()} className="mt-2 font-semibold text-emerald-700 underline disabled:text-slate-400">{verificationCooldown > now ? `Gửi lại sau ${Math.ceil((verificationCooldown - now) / 1000)}s` : 'Gửi liên kết xác thực email'}</button>{verificationMessage && <p role="status" className="mt-2 text-emerald-800">{verificationMessage}</p>}</div>}
    {error && !receipt && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    <dialog ref={dialog} onCancel={e => { if (busy) e.preventDefault() }} className="m-auto w-[min(95vw,460px)] rounded-2xl p-0 shadow-2xl backdrop:bg-slate-950/60" aria-labelledby="contract-otp-title"><form onSubmit={verify} className="space-y-5 p-6"><h2 id="contract-otp-title" className="text-xl font-bold">Xác nhận giao kết hợp đồng</h2><p className="text-sm text-slate-600">Nhập mã 6 chữ số đã gửi đến <strong>{receipt?.maskedEmail}</strong>. Không chia sẻ mã.</p><label className="block space-y-2 text-sm font-semibold">Mã xác nhận<input ref={input} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0,6))} className="w-full rounded-xl border border-emerald-300 p-3 text-center text-2xl tracking-[.45em] outline-none focus:ring-4 focus:ring-emerald-100" required/></label><p role="timer" className="text-sm text-slate-500">{seconds ? `Mã hết hạn sau ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2,'0')}` : 'Mã đã hết hạn. Vui lòng gửi lại.'}</p>{error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}<button type="button" disabled={busy || cooldown > 0} onClick={() => void send()} className="text-sm font-semibold text-emerald-700 disabled:text-slate-400">{cooldown ? `Gửi lại sau ${cooldown}s` : 'Gửi lại mã'}</button><div className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => { dialog.current?.close(); setReceipt(null); setCode('') }} className="rounded-lg border px-4 py-2">Hủy</button><button type="submit" disabled={busy || seconds === 0 || code.length !== 6} className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Đang xác nhận...' : 'Xác nhận'}</button></div></form></dialog>
  </section>
}
