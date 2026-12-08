export type SupplyContractStatus =
  | "PENDING_WAREHOUSE"
  | "PENDING_SUPPLIER"
  | "SUPPLIER_REJECTED"
  | "PENDING_ADMIN"
  | "ADMIN_REJECTED"
  | "APPROVED"
  | "CANCELLATION_REQUESTED"
  | "PENDING_ADMIN_CANCELLATION"
  | "CANCELLATION_REJECTED"
  | "CANCELLED";

export type DeliveryPeriod = "WEEK" | "MONTH" | "ONCE";

export interface ProcurementTerms {
  expectedHarvestDate?: string | null; expectedDeliveryDate?: string | null;
  qualityRequirements?: string; paymentMethod?: string; paymentDeadline?: string;
  deliveryLocation?: string; transportResponsibilities?: string; packagingRequirements?: string;
  buyerRepresentativeCapacity?: string; buyerAuthorityBasis?: string;
  supplierRepresentativeCapacity?: string; supplierAuthorityBasis?: string;
  quantityTolerancePercent: number; severeShortfallThresholdPercent?: number; growingAreaId?: number | null;
}
export interface ContractConfirmationInfo {
  partyType: string; confirmerName: string; representativeCapacity: string; authorityBasis: string;
  email: string; method: string; contentHash: string; revision: number; confirmedAt: string;
}

export interface SupplyContractSummary {
  contractMode?: 'LEGACY_PERIODIC' | 'PREHARVEST_V2';
  unitPriceExact?: string;
  id: number;
  contractCode: string;
  supplierName: string;
  cropTypeName: string;
  deliveryQuantityKg: number;
  deliveryPeriod: DeliveryPeriod;
  unitPriceVndPerKg: number;
  startDate: string;
  endDate: string;
  status: SupplyContractStatus;
  revision: number;
  createdAt: string;
  isEffective: boolean;
}

export interface SupplyContractDetail extends SupplyContractSummary {
  procurement?: ProcurementTerms | null;
  confirmations?: ContractConfirmationInfo[];
  receivedQuantityKg?: number; waivedQuantityKg?: number;
  approvedDeliveryQuantityKg?: number | null; supplyObligationComplete?: boolean;
  documentContent?: string | null;
  documentHash?: string | null;
  documentSentAt?: string | null;
  cropCode?: string | null;
  supplierId: number;
  cropTypeId: number;
  terms: string | null;
  warehouseManagerName: string;
  supplierRespondedAt: string | null;
  supplierRejectionReason: string | null;
  adminName: string | null;
  adminReviewedAt: string | null;
  adminRejectionReason: string | null;
  cancellationRequestedAt: string | null;
  cancellationRequestReason: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  attachmentFileName: string | null;
  attachmentContentType: string | null;
  attachmentUploadedAt: string | null;
  hasOverdueDelivery: boolean;
  overdueDeliveryDueDate: string | null;
}

export interface SupplyContractPage {
  items: SupplyContractSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface SupplyContractSupplierOption {
  id: number;
  code: string;
  name: string;
  cropTypeIds: number[];
}

export interface SupplyContractCropTypeOption {
  id: number;
  code: string;
  name: string;
  categoryName: string;
}

export interface SupplyContractOptions {
  suppliers: SupplyContractSupplierOption[];
  cropTypes: SupplyContractCropTypeOption[];
}

export interface SupplyContractBatchOption {
  quantityTolerancePercent?: number;
  contractMode?: string;
  waivedQuantityKg?: number;
  approvedDeliveryQuantityKg?: number | null;
  expectedDeliveryDate?: string | null;
  canDeclare?: boolean;
  declarationLockReason?: string | null;
  id: number;
  contractCode: string;
  cropTypeId: number;
  cropTypeName: string;
  categoryName: string;
  deliveryQuantityKg: number;
  usedQuantityKg: number;
  remainingQuantityKg: number;
  deliveredQuantityKg: number;
  pendingQuantityKg: number;
  outstandingQuantityKg: number;
  deliveryPeriod: DeliveryPeriod;
  unitPriceVndPerKg: number;
  startDate: string;
  endDate: string;
  quotaPeriodStartDate: string;
  quotaPeriodEndDate: string;
}

export interface CreateSupplyContractRequest {
  procurement?: ProcurementTerms | null;
  supplierId: number;
  cropTypeId: number;
  deliveryQuantityKg: number;
  deliveryPeriod: DeliveryPeriod;
  unitPriceVndPerKg: number | string;
  startDate: string;
  endDate: string;
  terms: string | null;
}

export type UpdateSupplyContractRequest = Omit<
  CreateSupplyContractRequest,
  "supplierId" | "cropTypeId"
>;
