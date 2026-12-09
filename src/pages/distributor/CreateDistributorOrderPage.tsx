import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router'
import { ROUTES } from '@/constants/routes'
import { createDistributorOrder } from '@/services/orderService'
import { getAuthErrorMessage } from '@/services/authService'
import { getMyProfile } from '@/services/userProfileService'
import type { CatalogLot } from '@/types/order'
import { DistributorHeader } from '@/features/distributor-orders/shared'
import type { DistributorOutletContext } from '@/layouts/DistributorLayout'
import { field, money, panel, primary, vietnamToday, weight } from '@/features/distributor-orders/format'
import { selectedTotal, selectedWeight, WEIGHT_POLICY } from '@/features/distributor-orders/weightPurchase'
const DeliveryAddressMap = lazy(() => import('@/components/common/DeliveryAddressMap'))

export default function CreateDistributorOrderPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as { lots?: CatalogLot[] } | null
  const { selectedLots, setSelectedLots } = useOutletContext<DistributorOutletContext>()
  const lots = selectedLots.length ? selectedLots : state?.lots ?? []
  const requestId = useRef<string | null>(null)
  const submission = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [address, setAddress] = useState('')
  const [mapOpen, setMapOpen] = useState(false)
  const [phone, setPhone] = useState('')
  const [profileLoading, setProfileLoading] = useState(true)
  const [profileError, setProfileError] = useState('')
  const [profileReload, setProfileReload] = useState(0)
  const [deliveryDate, setDeliveryDate] = useState('')
  const [note, setNote] = useState('')
  const [policyAccepted, setPolicyAccepted] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setProfileLoading(true); setProfileError('')
      try {
        const profile = await getMyProfile(controller.signal)
        if (!controller.signal.aborted) setPhone((profile.distributor?.phoneNumber?.trim() || profile.phoneNumber?.trim() || '').replace(/\D/g, ''))
      } catch (cause) {
        if (!controller.signal.aborted) { setPhone(''); setProfileError(getAuthErrorMessage(cause, 'Không tải được số điện thoại từ hồ sơ.')) }
      } finally { if (!controller.signal.aborted) setProfileLoading(false) }
    }, 0)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [profileReload])
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (submission.current || profileLoading || profileError) return
    if (!policyAccepted) { setError('Vui lòng đọc và chấp thuận chính sách đặt hàng.'); return }
    if (!/^[0-9]{10,30}$/.test(phone)) {
      setError('Vui lòng cập nhật số điện thoại hợp lệ trong hồ sơ trước khi đặt hàng.')
      return
    }
    submission.current = true; setBusy(true); setError(null)
    requestId.current ??= crypto.randomUUID()
    try {
      const order = await createDistributorOrder({ acceptedPolicyVersion: WEIGHT_POLICY, requestId: requestId.current, lots: lots.map(l => ({ batchId: l.batchId, expectedPrice: 0, expectedWeightKg: l.weightKg, requestedWeightKg: selectedWeight(l), expectedPricePer100Kg: l.pricePer100Kg ?? 0 })), deliveryAddress: address.trim(), contactPhone: phone.trim(), expectedDeliveryDate: deliveryDate || null, note: note.trim() || undefined })
      setSelectedLots([])
      navigate(ROUTES.DISTRIBUTOR_ORDER_DETAIL.replace(':id', String(order.id)), { replace: true, state: { message: 'Đã gửi đơn mua theo kg và giữ chỗ, đang chờ quản lý kho duyệt.' } })
    } catch (cause) { setError(getAuthErrorMessage(cause, 'Không thể tạo đơn. Vui lòng thử lại.')) }
    finally { submission.current = false; setBusy(false) }
  }
  return <div className="mx-auto max-w-[1100px] space-y-5"><DistributorHeader icon="package" title="Tạo đơn hàng" description="Kiểm tra các lô đã chọn và thông tin nhận hàng trước khi gửi đơn." />
    {!lots.length ? <div className={panel}>Bạn chưa chọn lô hàng. <Link className="text-emerald-700 underline" to={ROUTES.DISTRIBUTOR_CATALOG}>Chọn lô đang bán</Link></div> : <form onSubmit={e => void submit(e)} className="dist-order-form grid gap-5 lg:grid-cols-2">
      <section className={panel}><h2 className="font-bold">Các lô đặt mua ({lots.length})</h2><div className="mt-4 divide-y">{lots.map(l => <div key={l.batchId} className="flex justify-between gap-4 py-3"><div><Link className="font-semibold text-emerald-700 underline" to={ROUTES.DISTRIBUTOR_LOT_DETAIL.replace(':id', String(l.batchId))} state={{ selectedLots: lots }}>{l.productName}</Link><p className="text-xs text-slate-500">{l.batchCode} · 1 lô · {weight(selectedWeight(l))} kg</p></div><b className="whitespace-nowrap text-sm">{money(selectedTotal(l))}</b></div>)}</div><div className="dist-checkout-summary"><div><span>Số lô</span><b>{lots.length}</b></div><div><span>Tổng khối lượng</span><b>{weight(lots.reduce((sum, lot) => sum + selectedWeight(lot), 0))} kg</b></div><div className="dist-checkout-grand-total"><span>Tổng giá trị đơn</span><b>{money(lots.reduce((sum, lot) => sum + selectedTotal(lot), 0))}</b></div></div><p className="mt-4 text-sm text-slate-500">Mua theo khối lượng. Thanh toán bên ngoài hệ thống. Đơn gửi thành công được giữ chỗ, chờ quản lý kho duyệt.</p><Link to={ROUTES.DISTRIBUTOR_CATALOG} className="mt-4 inline-block text-sm text-emerald-700 underline">Chọn lại lô</Link></section>
      <section className={`${panel} space-y-4`}><h2 className="font-bold">Thông tin giao hàng</h2>
        <div className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor="delivery-address" className="text-sm">Địa chỉ nhận hàng <span className="text-rose-600">*</span></label><button type="button" disabled={busy} onClick={() => setMapOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"><MapPin size={16} /> Chọn trên bản đồ</button></div><textarea id="delivery-address" aria-label="Địa chỉ nhận hàng" className={field} required maxLength={500} rows={3} value={address} disabled={busy} onChange={e => setAddress(e.target.value)} /><p className="text-xs text-slate-500">Chọn vị trí trên bản đồ để lấy địa chỉ gợi ý, sau đó bổ sung số nhà hoặc chỉ dẫn giao hàng.</p></div>
        <div className="text-sm"><label htmlFor="delivery-phone">Số điện thoại <span className="text-rose-600">*</span></label><input id="delivery-phone" aria-label="Số điện thoại giao hàng" className={`${field} mt-1 bg-slate-50`} type="tel" readOnly value={phone} disabled={profileLoading} placeholder={profileLoading ? 'Đang lấy số điện thoại từ hồ sơ...' : 'Chưa có số điện thoại trong hồ sơ'} /><p className="mt-1 text-xs text-slate-500">Lấy từ hồ sơ nhà phân phối. <Link className="text-emerald-700 underline" to={ROUTES.PROFILE}>Cập nhật hồ sơ</Link></p>
          {profileError && <p role="alert" className="mt-2 text-rose-700">{profileError} <button type="button" disabled={busy || profileLoading} className="underline" onClick={() => setProfileReload(n => n + 1)}>Tải lại</button></p>}
          {!profileLoading && !profileError && !/^[0-9]{10,30}$/.test(phone) && <p role="alert" className="mt-2 text-rose-700">Vui lòng bổ sung số điện thoại trong hồ sơ để gửi đơn.</p>}
        </div>
        <label className="block text-sm">Ngày mong muốn nhận hàng <span className="text-slate-500">(không bắt buộc)</span><input className={`${field} mt-1`} type="date" min={vietnamToday()} value={deliveryDate} disabled={busy} onChange={e => setDeliveryDate(e.target.value)} /><span className="mt-1 block text-xs text-slate-500">Đây là đề nghị của bạn. Lịch giao thực tế sẽ được thống nhất sau khi kho duyệt đơn.</span></label>
        <label className="block text-sm">Ghi chú<textarea className={`${field} mt-1`} maxLength={1000} rows={3} value={note} disabled={busy} onChange={e => setNote(e.target.value)} /></label>
        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950"><h3 className="font-bold">Chính sách đặt hàng theo khối lượng</h3><p>Đặt theo bước 100 kg hoặc MAX tồn khả dụng. Hệ thống giữ chỗ khi gửi đơn thành công; kho duyệt trước khi soạn/xuất. Giá trên 100 kg được chốt theo đơn, thanh toán ngoài hệ thống.</p><p>Nếu hao hụt làm giảm lượng giao của một dòng: dưới 50%, bạn được chấp thuận/từ chối khối lượng và thành tiền mới do quản lý kho đề xuất; từ 50% trở lên, dòng hàng bị ảnh hưởng được hủy và các dòng khác giữ nguyên. Tỷ lệ tính tích lũy trên lượng ban đầu của dòng thực sự bị ảnh hưởng.</p><p>Khi có thay đổi, bạn xem lại toàn đơn và chọn giữ hoặc bỏ từng dòng, hoặc hủy toàn đơn. Kho xuất cùng lúc toàn bộ các dòng còn lại đã được bạn xác nhận. Hàng đã xuất/giao xử lý theo quy trình sau giao hàng.</p><label className="flex items-start gap-3 font-semibold"><input type="checkbox" required checked={policyAccepted} disabled={busy} onChange={e => setPolicyAccepted(e.target.checked)} className="mt-1.5 accent-emerald-700"/>Tôi đã đọc và đồng ý chính sách trên.</label></div>
        {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <button className={`${primary} w-full`} disabled={busy || profileLoading || !!profileError || !/^[0-9]{10,30}$/.test(phone)}>{busy ? 'Đang gửi đơn...' : 'Gửi đơn chờ duyệt'}</button>
      </section>
    </form>}
    {mapOpen && <Suspense fallback={<p role="status">Đang mở bản đồ...</p>}><DeliveryAddressMap address={address} onCancel={() => setMapOpen(false)} onChoose={value => { setAddress(value); setMapOpen(false) }} /></Suspense>}
  </div>
}
