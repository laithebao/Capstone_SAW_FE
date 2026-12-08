import { Link } from 'react-router'
import type { AdjustmentDetail } from '@/types/stockAdjustment'
import { ROUTES } from '@/constants/routes'
import { pickingKg } from '@/features/operation/pickingFormat'

export default function AdjustmentScopeNotice({ data, manager = false }: { data: AdjustmentDetail; manager?: boolean }) {
  if (!data.scopeType || data.scopeType === 'BATCH') return null
  const route = manager ? ROUTES.WAREHOUSE_STOCK_ADJUSTMENT_DETAIL : ROUTES.OPERATION_STOCK_ADJUSTMENT_DETAIL
  return <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
    <p className="font-semibold">{data.scopeType === 'ORDER' ? 'Kiểm đếm phần hàng giữ cho đơn' : 'Xử lý phần hàng cách ly ngoài đơn'}</p>
    <p>Phạm vi phiếu: {pickingKg(data.summary.systemQuantity)}. Khi duyệt, tồn toàn kho chỉ giảm {pickingKg(data.summary.systemQuantity - data.summary.actualQuantity)}. Các phần hàng khác được giữ nguyên.</p>
    {data.scopeType === 'REMAINDER' && <p>Phần này được cách ly khỏi tồn bán được. Phiếu này không chặn xuất phần hàng tốt đã được xác nhận của đơn.</p>}
    {data.followUpIds?.map(id => <Link key={id} className="block font-semibold underline" to={route.replace(':id', String(id))}>Xem phiếu liên quan #{id}</Link>)}
    {!manager && data.summary.status === 'REJECTED' && data.scopeType === 'REMAINDER' && !data.followUpIds?.length && <Link className="inline-block rounded-lg border border-emerald-700 bg-white px-4 py-2 font-semibold" to={`${ROUTES.OPERATION_STOCK_ADJUSTMENT_CREATE}?batchId=${data.summary.productBatchId}&quarantineId=${data.summary.id}`}>Kiểm đếm lại phần cách ly</Link>}
    {!manager && data.summary.status === 'REJECTED' && data.scopeType === 'ORDER' && !data.followUpIds?.length && <p>Về đơn hàng để lập báo cáo kiểm đếm mới. Bằng chứng cũ được giữ trong lịch sử.</p>}
  </div>
}
