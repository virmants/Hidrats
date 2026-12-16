/**
 * Turning what a person typed into a number, with the range checks from the brief.
 * Pure functions, no UI and no storage.
 */

export type ParseFailure =
  | 'empty' //         nothing typed
  | 'not-a-number' //  letters, two separators, spaces inside, ...
  | 'negative' //      below 0
  | 'zero' //          0 where a positive number is needed
  | 'above-max' //     above the allowed maximum

export type ParseResult =
  | { ok: true; value: number }
  | { ok: false; reason: ParseFailure }

/** Carbohydrate per 100 g / 100 ml can never be above 100 g. */
export const MAX_CARBS_PER_100 = 100
/** Typo guard for one weighed amount (grams or millilitres). */
export const MAX_AMOUNT = 5000
/** Typo guard for a meal target in grams of carbohydrate. This is not a suggested value. */
export const MAX_TARGET = 500

const NUMBER_PATTERN = /^(\d+[.,]?\d*|[.,]\d+)$/

/**
 * Accepts "12", "12.5", "12,5", ".5", ",5", "12," (a separator typed last).
 * Rejects thousands separators ("1.000,5"), exponents, spaces inside, letters.
 * A leading minus is recognised so we can say "negative" instead of "not a number".
 */
export function parseDecimal(raw: string): ParseResult {
  const text = raw.trim()
  if (text === '') return { ok: false, reason: 'empty' }

  let negative = false
  let body = text
  if (body.startsWith('-') || body.startsWith('−')) {
    negative = true
    body = body.slice(1)
  }

  if (!NUMBER_PATTERN.test(body)) return { ok: false, reason: 'not-a-number' }

  const value = Number(body.replace(',', '.'))
  if (!Number.isFinite(value)) return { ok: false, reason: 'not-a-number' }

  if (negative) return { ok: false, reason: 'negative' }
  return { ok: true, value }
}

/** Carbohydrate per 100 g or 100 ml: 0 to 100 inclusive. 0 is a real value, empty is not. */
export function parseCarbsPer100(raw: string): ParseResult {
  const parsed = parseDecimal(raw)
  if (!parsed.ok) return parsed
  if (parsed.value > MAX_CARBS_PER_100) return { ok: false, reason: 'above-max' }
  return parsed
}

/** An amount to weigh or pour: 0 up to MAX_AMOUNT. */
export function parseAmount(raw: string): ParseResult {
  const parsed = parseDecimal(raw)
  if (!parsed.ok) return parsed
  if (parsed.value > MAX_AMOUNT) return { ok: false, reason: 'above-max' }
  return parsed
}

/** Optional energy per 100 g / 100 ml in kcal. Display only, never used in calculations. */
export const MAX_KCAL_PER_100 = 900

export function parseKcalPer100(raw: string): ParseResult {
  const parsed = parseDecimal(raw)
  if (!parsed.ok) return parsed
  if (parsed.value > MAX_KCAL_PER_100) return { ok: false, reason: 'above-max' }
  return parsed
}

/** A meal target typed in by the family: above 0, up to MAX_TARGET. */
export function parseTarget(raw: string): ParseResult {
  const parsed = parseDecimal(raw)
  if (!parsed.ok) return parsed
  if (parsed.value === 0) return { ok: false, reason: 'zero' }
  if (parsed.value > MAX_TARGET) return { ok: false, reason: 'above-max' }
  return parsed
}
