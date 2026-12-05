import { apiClient } from '@/services/apiClient'
import type { ApiResponse } from '@/types/api'
import type { DeliveryRefusalReport } from '@/types/deliveryRefusal'

export async function getDeliveryRefusalReports(orderId: number, signal?: AbortSignal) {
  return (await apiClient.get<ApiResponse<DeliveryRefusalReport[]>>(`/order-delivery-refusals/${orderId}`, { signal })).data.data
}

export async function getDeliveryRefusalImage(url: string, signal: AbortSignal) {
  if (!/^\/api\/order-delivery-refusals\/\d+\/evidence\/[a-f\d-]+$/i.test(url)) throw new Error('Đường dẫn ảnh bằng chứng không hợp lệ.')
  const response = await apiClient.get<Blob>(url.substring(4), { responseType: 'blob', signal })
  return response.data
}
