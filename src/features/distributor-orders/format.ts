import { parseApiTimestamp } from '@/utils/vietnamTime'
import { formatVietnamDateTime } from '@/utils/vietnamTime'
export const orderStatuses: Record<string, string> = {
  PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', ISSUED: 'Đã xuất kho', DISPATCHED: 'Đang giao hàng',
  RESERVED: 'Đã giữ hàng', PARTIALLY_PICKED: 'Đang soạn một phần', PICKED: 'Đã soạn đủ', PARTIALLY_ISSUED: 'Đã xuất một phần',
  DELIVERED: 'Đã nhận hàng', REJECTED: 'Bị từ chối', CANCELLED: 'Đã hủy', RETURNED: 'Đã trả hàng',
  DELIVERY_REFUSED: 'Đã từ chối nhận hàng',
  PARTIALLY_REFUSED: 'Từ chối một phần',
}
export const money = (value: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 }).format(value)
export const weight = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
export const date = (value: string | null) => value ? value.slice(0, 10).split('-').reverse().join('/') : '—'
export const timestamp = (value: string) => formatVietnamDateTime(/(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`)
export const vietnamToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(parseApiTimestamp(new Date()))
export const field = 'dist-field w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm'
export const primary = 'dist-button rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50'
export const panel = 'dist-panel rounded-xl border border-slate-200 bg-white p-5 shadow-sm'

