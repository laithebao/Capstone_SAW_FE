import type { CriterionResultDto, QcInspectionDetailDto } from '../types/inspection'

export interface InspectionCompletionIssue {
  tab: 'sensory' | 'lab' | 'environment' | 'images' | 'temp_log'
  message: string
}

export function isCriterionResultFilled(
  criterion: Pick<CriterionResultDto, 'dataType' | 'numericValue' | 'textValue' | 'booleanValue'>,
): boolean {
  switch (criterion.dataType) {
    case 'NUMBER': return typeof criterion.numericValue === 'number' && Number.isFinite(criterion.numericValue)
    case 'TEXT': return typeof criterion.textValue === 'string' && criterion.textValue.trim().length > 0
    case 'BOOLEAN': return typeof criterion.booleanValue === 'boolean'
    default: return false
  }
}

export function getInspectionCompletionIssues(
  inspection: Pick<QcInspectionDetailDto, 'criteriaResults' | 'images' | 'environmentLogs'>,
): InspectionCompletionIssue[] {
  const issues: InspectionCompletionIssue[] = []
  const groups = [
    { group: 'SENSORY', tab: 'sensory', label: 'cảm quan' },
    { group: 'LAB', tab: 'lab', label: 'phòng lab' },
    { group: 'ENVIRONMENT', tab: 'environment', label: 'môi trường' },
  ] as const
  for (const { group, tab, label } of groups) {
    const missing = inspection.criteriaResults.filter(criterion =>
      criterion.criterionGroup === group && !isCriterionResultFilled(criterion),
    )
    if (missing.length > 0) {
      issues.push({
        tab,
        message: `Nhập và lưu ${missing.length} tiêu chí ${label} còn thiếu: ${missing.map(criterion => `${criterion.criterionCode} – ${criterion.criterionName}`).join(', ')}.`,
      })
    }
  }
  if (!inspection.images.some(image => image.fileUrl?.trim())) {
    issues.push({ tab: 'images', message: 'Tải lên ít nhất một ảnh bằng chứng.' })
  }
  if (!inspection.environmentLogs.some(log =>
    Number.isFinite(log.temperatureC) &&
    typeof log.humidityPct === 'number' && Number.isFinite(log.humidityPct) &&
    log.humidityPct >= 0 && log.humidityPct <= 100,
  )) {
    issues.push({ tab: 'temp_log', message: 'Nhập và lưu đủ nhiệt độ, độ ẩm trong một bản ghi nhiệt ẩm bảo quản.' })
  }
  return issues
}

export function validateInspectionMeasurements(temperature: string, humidity: string): string | null {
  if (!temperature.trim()) return 'Nhiệt độ là bắt buộc.'
  if (!Number.isFinite(Number(temperature))) return 'Nhiệt độ phải là số hợp lệ.'
  if (!humidity.trim()) return 'Độ ẩm là bắt buộc.'
  const humidityPct = Number(humidity)
  if (!Number.isFinite(humidityPct) || humidityPct < 0 || humidityPct > 100) {
    return 'Độ ẩm phải là số trong khoảng từ 0 đến 100%.'
  }
  return null
}
