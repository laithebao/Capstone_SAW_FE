export function totalCapacityMinimum(stored: number, allocated: number) {
  return Math.max(stored, allocated)
}

export function locationCapacityMaximum(total: number | null, allocated: number, current = 0) {
  return total == null ? null : Math.max(0, total - allocated + current)
}

export function validCapacity(value: string, minimum: number, maximum: number | null = null) {
  const n = Number(value)
  return /^\d+(\.\d{1,3})?$/.test(value) && Number.isFinite(n) && n > 0 && n < 1e15
    && n >= minimum && (maximum == null || n <= maximum)
}
