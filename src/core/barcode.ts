/**
 * Barcode helpers: validation (check digit), normalisation and UPC-E expansion.
 * A misread barcode must never look up the wrong product, so every code is
 * checked with the GS1 check digit before it is used.
 */

export type BarcodeFailure = 'empty' | 'not-digits' | 'bad-length' | 'bad-check'

export type BarcodeResult =
  | { ok: true; code: string }
  | { ok: false; reason: BarcodeFailure }

/** GS1 check digit: weights 3,1,3,1… counted from the digit left of the check digit. */
export function hasValidCheckDigit(digits: string): boolean {
  if (!/^\d+$/.test(digits) || digits.length < 2) return false
  const body = digits.slice(0, -1)
  let sum = 0
  for (let i = 0; i < body.length; i++) {
    const digit = Number(body[body.length - 1 - i])
    sum += digit * (i % 2 === 0 ? 3 : 1)
  }
  return (10 - (sum % 10)) % 10 === Number(digits[digits.length - 1])
}

/** Expand an 8-digit UPC-E code to the 12-digit UPC-A it stands for. */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null
  const n = code[0]
  const x = code.slice(1, 7)
  const check = code[7]
  const last = x[5]
  let body: string
  if (last <= '2') body = n + x.slice(0, 2) + last + '0000' + x.slice(2, 5)
  else if (last === '3') body = n + x.slice(0, 3) + '00000' + x.slice(3, 5)
  else if (last === '4') body = n + x.slice(0, 4) + '00000' + x[4]
  else body = n + x.slice(0, 5) + '0000' + last
  return body + check
}

/**
 * Turn what was typed or scanned into the code used for lookups.
 * - 13 digits (EAN-13) and 8 digits (EAN-8) are used as they are.
 * - 12 digits (UPC-A) get a leading 0, which is how Open Food Facts stores them.
 * - An 8-digit code that is not a valid EAN-8 but is a valid UPC-E is expanded.
 *   `isUpcE` is set when the camera says the code was a UPC-E.
 */
export function normaliseBarcode(raw: string, options: { isUpcE?: boolean } = {}): BarcodeResult {
  const text = raw.replace(/[\s-]/g, '')
  if (text === '') return { ok: false, reason: 'empty' }
  if (!/^\d+$/.test(text)) return { ok: false, reason: 'not-digits' }

  if (text.length === 8) {
    const asUpcE = expandUpcE(text)
    const upcEValid = asUpcE !== null && hasValidCheckDigit(asUpcE)
    if (options.isUpcE && upcEValid) return { ok: true, code: '0' + asUpcE }
    if (hasValidCheckDigit(text)) return { ok: true, code: text }
    if (upcEValid) return { ok: true, code: '0' + asUpcE }
    return { ok: false, reason: 'bad-check' }
  }
  if (text.length === 12 || text.length === 13) {
    if (!hasValidCheckDigit(text)) return { ok: false, reason: 'bad-check' }
    return { ok: true, code: text.length === 12 ? '0' + text : text }
  }
  return { ok: false, reason: 'bad-length' }
}
