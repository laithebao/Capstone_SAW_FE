import type { CatalogLot } from '@/types/order'

// Milligrams are not used: SQL weights have exactly three decimal places (integer grams).
const grams = (kg: number) => Math.round(kg * 1000)
export const WEIGHT_POLICY = 'WEIGHT_V2'
export function initialQuantity(available: number) { return Math.min(100, available) }
export function validQuantity(quantity: number, available: number) {
  const q = grams(quantity), a = grams(available)
  return Number.isSafeInteger(q) && Number.isSafeInteger(a)
    && Math.abs(quantity - q / 1000) <= Math.max(1, Math.abs(quantity)) * Number.EPSILON
    && Math.abs(available - a / 1000) <= Math.max(1, Math.abs(available)) * Number.EPSILON
    && q > 0 && q <= a && (q === a || q >= 100000 && q % 100000 === 0)
}
export function selectedWeight(lot: CatalogLot) { return lot.requestedWeightKg ?? initialQuantity(lot.weightKg) }
export function purchaseTotal(kg: number, pricePer100Kg: number) {
  if (!Number.isFinite(kg) || !Number.isFinite(pricePer100Kg) || kg < 0 || pricePer100Kg < 0) return 0
  // Integer grams and cents: round only the final line amount, matching the server's positive midpoint rule.
  const numerator = BigInt(grams(kg)) * BigInt(Math.round(pricePer100Kg * 100))
  return Number((numerator + 50_000n) / 100_000n) / 100
}
export function selectedTotal(lot: CatalogLot) { return purchaseTotal(selectedWeight(lot), lot.pricePer100Kg ?? 0) }
