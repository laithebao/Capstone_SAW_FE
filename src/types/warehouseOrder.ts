export interface WarehouseDistributorOrderSummary {
  id: number;
  orderCode: string;
  status: string;
  distributorName: string;
  lineCount: number;
  totalAmount: number;
  createdAt: string;
  stockAvailable: boolean;
}
export interface WarehouseDistributorOrderPage {
  items: WarehouseDistributorOrderSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
}
export interface WarehouseDistributorOrderLine {
  agreedPricePer100Kg?: number | null;
  reservedWeightKg?: number;
  orderDetailId: number;
  productName: string;
  batchCode?: string;
  requestedWeightKg: number;
  availableWeightKg: number;
  unitPrice: number;
  approvedWeightKg: number;
  stockAvailable: boolean;
}
export interface WarehouseDistributorOrderDetail {
  id: number;
  orderCode: string;
  status: string;
  distributorName: string;
  totalAmount: number;
  createdAt: string;
  expectedDeliveryDate?: string;
  deliveryAddress: string;
  contactPhone?: string;
  orderNote?: string;
  stockAvailable: boolean;
  cancellationReason?: string | null;
  distributorCode?: string | null;
  receiverName?: string | null;
  approvedAt?: string | null;
  receivedAt?: string | null;
  rejectionReason?: string | null;
  history?: { oldStatus: string | null; newStatus: string; changedAt: string; reason: string | null; actorName: string | null }[];
  adjustments?: { id: number; code: string; state: string }[];
  lines: WarehouseDistributorOrderLine[];
}
