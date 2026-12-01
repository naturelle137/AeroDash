export const ambiguousComma = (raw: string) => /^\d+,\d{3}$/.test(raw.trim())
export const ambiguousCommaMessage = 'A comma followed by three digits is ambiguous: it may be a decimal separator or a thousands separator. Use a point for decimals or omit the thousands separator.'
export const planningDecimal = (raw: string) => !ambiguousComma(raw) && /^\d+(?:[.,]\d+)?$/.test(raw.trim()) ? Number(raw.trim().replace(',', '.')) : NaN
