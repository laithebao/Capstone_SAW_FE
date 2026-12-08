import type { SupplyContractBatchOption } from '@/types/supplyContract'

type DeliveryContract = Pick<SupplyContractBatchOption, 'contractMode' | 'deliveryQuantityKg' | 'remainingQuantityKg' | 'approvedDeliveryQuantityKg' | 'quantityTolerancePercent'>

export function declarationQuantityError(contract: DeliveryContract | null, weightKg: number | null): string | null {
  if (!contract || weightKg == null) return null
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 'Vui lòng nhập khối lượng hợp lệ lớn hơn 0.'
  if (weightKg > contract.remainingQuantityKg) return `Khối lượng vượt quá ${new Intl.NumberFormat('vi-VN').format(contract.remainingQuantityKg)} kg được phép giao.`
  if (contract.contractMode !== 'PREHARVEST_V2') return null
  if (contract.approvedDeliveryQuantityKg != null) {
    return Math.abs(weightKg - contract.approvedDeliveryQuantityKg) > 0.000001
      ? `Vui lòng khai báo đúng ${new Intl.NumberFormat('vi-VN').format(contract.approvedDeliveryQuantityKg)} kg đã được duyệt theo bằng chứng.` : null
  }
  const minimum = contract.deliveryQuantityKg * (100 - (contract.quantityTolerancePercent ?? 10)) / 100
  return weightKg < minimum - 0.000001 ? 'Sản lượng thiếu ngoài dung sai. Cần gửi bằng chứng và được quản lý kho chấp thuận trước khi khai báo lô.' : null
}
