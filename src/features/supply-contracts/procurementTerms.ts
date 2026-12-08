import type { ProcurementTerms } from '@/types/supplyContract'

export function emptyProcurement(): ProcurementTerms {
  return { quantityTolerancePercent: 10 }
}
