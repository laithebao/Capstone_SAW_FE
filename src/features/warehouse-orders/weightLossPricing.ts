export const validProposedPrice = (value: string) => /^\d+(\.\d{1,2})?$/.test(value)
  && Number.isFinite(Number(value)) && Number(value) > 0 && Number(value) <= Number.MAX_SAFE_INTEGER
