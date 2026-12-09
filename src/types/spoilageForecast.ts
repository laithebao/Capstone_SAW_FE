/**
 * AI phân tích lô có nguy cơ hao hụt. Không có mức rủi ro, phần trăm hao hụt hay điểm số:
 * AI chỉ nêu lô nào có nguy cơ, nguyên nhân (kèm số liệu và tài liệu) và giải pháp đề xuất.
 */
export type AssessmentStatus =
  | 'AT_RISK'      // AI nêu nguy cơ, còn nguyên nhân kiểm chứng được
  | 'NOT_AT_RISK'  // AI không nêu nguy cơ, kèm lý do dẫn số liệu
  | 'NO_BASIS'     // AI có nhận định nhưng không còn căn cứ kiểm chứng được
  | 'UNASSESSED'   // chưa xét được (AI hoặc kho tài liệu lỗi)
  | 'LEGACY';      // bản ghi của chức năng dự báo cũ

export type ActionOwnerRole = 'WAREHOUSE_MANAGER' | 'OPERATION_STAFF' | 'QC_STAFF' | 'ADMINISTRATOR';

/** Số liệu gốc trong cơ sở dữ liệu làm căn cứ cho một nguyên nhân. */
export interface ForecastEvidenceItem {
  factKey: string;
  label: string;
  value: string;
  unit: string | null;
}

/** Đoạn tài liệu tham chiếu được trích dẫn cho một nguyên nhân. */
export interface ForecastSourceItem {
  chunkId: string;
  title: string;
  sourceFile: string;
  excerpt: string;
}

export interface ForecastCauseItem {
  text: string;
  evidence: ForecastEvidenceItem[];
  sources: ForecastSourceItem[];
}

/** Giải pháp do AI đề xuất, gắn với một nguyên nhân (causeIndex bắt đầu từ 0). */
export interface ForecastActionItem {
  text: string;
  causeIndex: number;
  ownerRole: ActionOwnerRole | string;
  reason: string;
  /** Mã việc trong danh mục chức năng SAW; rỗng ở bản ghi cũ. */
  actionCode?: string;
}

export interface ForecastDataGapItem {
  factKey: string;
  label: string;
}

/** Một số liệu của lô mà AI đã nhận (đọc từ bảng số liệu đã lưu). */
export interface ForecastFactItem {
  key: string;
  label: string;
  value: string;
  unit: string | null;
}

/** Cảnh báo chất lượng dữ liệu của lô do hệ thống tính (không do AI). */
export interface ForecastDataQualityItem {
  code: string;
  message: string;
}

export interface SpoilageForecastResponse {
  productBatchId: number;
  batchCode: string;
  productName: string;
  cropName: string;
  qualityGrade: string | null;
  status: AssessmentStatus;
  atRisk: boolean;
  causes: ForecastCauseItem[];
  actions: ForecastActionItem[];
  dataGaps: ForecastDataGapItem[];
  notAtRiskReason: string | null;
  generatedAt: string;
  isFromCache: boolean;
  modelVersion: string;
  /** Toàn bộ số liệu AI đã nhận cho lô; rỗng ở bản ghi cũ. */
  facts?: ForecastFactItem[];
  /** Cảnh báo chất lượng dữ liệu; rỗng khi không có hoặc ở bản ghi cũ. */
  dataQuality?: ForecastDataQualityItem[];
}

/** Kết quả của một lần phân tích toàn kho; các lô sắp theo mã lô, không xếp hạng. */
export interface SpoilageForecastEnvelope {
  eligibleBatchCount: number;
  assessedBatchCount: number;
  unassessedBatchCount: number;
  generatedAt: string | null;
  batches: SpoilageForecastResponse[];
}

export const OWNER_ROLE_LABELS: Record<string, string> = {
  WAREHOUSE_MANAGER: 'Quản lý kho',
  OPERATION_STAFF: 'Nhân viên vận hành',
  OPERATION: 'Nhân viên vận hành', // bản ghi cũ
  QC_STAFF: 'Nhân viên QC',
  ADMINISTRATOR: 'Quản trị viên',
};

export function ownerRoleLabel(role: string): string {
  return OWNER_ROLE_LABELS[role] ?? role;
}

/** Hiển thị số liệu kèm đơn vị, ví dụ "9.1 °C". */
export function formatEvidence(evidence: ForecastEvidenceItem): string {
  return evidence.unit ? `${evidence.value} ${evidence.unit}` : evidence.value;
}
