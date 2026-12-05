import { orderStatuses } from '@/features/distributor-orders/format'

export default function OrderStatusBadge({ status }: { status: string }) {
  const color = ['CANCELLED', 'REJECTED', 'DELIVERY_REFUSED', 'RETURNED'].includes(status)
    ? 'bg-rose-50 text-rose-800 ring-rose-200'
    : status === 'DELIVERED' ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
      : 'bg-sky-50 text-sky-800 ring-sky-200'
  return <span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${color}`}>
    {orderStatuses[status] ?? (status === 'PREPARED' ? 'Sẵn sàng xuất kho' : status)}
  </span>
}
