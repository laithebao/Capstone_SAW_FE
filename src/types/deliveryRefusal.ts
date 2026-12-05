export interface DeliveryRefusalEvidence { id: string; fileName: string; url: string }
export interface DeliveryRefusalReport {
  purchaseOrderId: number
  requestId: string
  orderCode: string
  reason: string
  createdAt: string
  images: DeliveryRefusalEvidence[]
  lots: { batchId: number; batchCode: string; productName: string; weightKg: number }[]
}
