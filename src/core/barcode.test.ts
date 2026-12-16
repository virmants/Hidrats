import { describe, expect, it } from 'vitest'
import { expandUpcE, hasValidCheckDigit, normaliseBarcode } from './barcode'

describe('check digit', () => {
  it.each(['3017620422003', '4006381333931', '96385074', '042100005264', '5449000000996'])(
    '%s is valid',
    (code) => expect(hasValidCheckDigit(code)).toBe(true),
  )

  it.each(['3017620422004', '4006381333932', '96385075', '042100005265'])(
    '%s has a wrong last digit',
    (code) => expect(hasValidCheckDigit(code)).toBe(false),
  )

  it('rejects non-digits and too-short input', () => {
    expect(hasValidCheckDigit('30176204220a3')).toBe(false)
    expect(hasValidCheckDigit('7')).toBe(false)
  })
})

describe('UPC-E expansion', () => {
  it('expands to the UPC-A it stands for', () => {
    expect(expandUpcE('04252614')).toBe('042100005264')
    expect(hasValidCheckDigit('042100005264')).toBe(true)
  })
  it('rejects codes that cannot be UPC-E', () => {
    expect(expandUpcE('96385074')).toBeNull() // number system must be 0 or 1
    expect(expandUpcE('1234')).toBeNull()
  })
})

describe('normaliseBarcode', () => {
  it('keeps EAN-13 and EAN-8', () => {
    expect(normaliseBarcode('3017620422003')).toEqual({ ok: true, code: '3017620422003' })
    expect(normaliseBarcode('96385074')).toEqual({ ok: true, code: '96385074' })
  })

  it('adds a leading 0 to a 12-digit UPC-A, as Open Food Facts stores it', () => {
    expect(normaliseBarcode('042100005264')).toEqual({ ok: true, code: '0042100005264' })
  })

  it('expands a scanned UPC-E', () => {
    expect(normaliseBarcode('04252614', { isUpcE: true })).toEqual({ ok: true, code: '0042100005264' })
  })

  it('ignores spaces and dashes typed by hand', () => {
    expect(normaliseBarcode(' 3017 6204-22003 ')).toEqual({ ok: true, code: '3017620422003' })
  })

  it('a wrong digit is refused, never looked up', () => {
    expect(normaliseBarcode('3017620422004')).toEqual({ ok: false, reason: 'bad-check' })
    expect(normaliseBarcode('96385075')).toEqual({ ok: false, reason: 'bad-check' })
  })

  it('other problems', () => {
    expect(normaliseBarcode('')).toEqual({ ok: false, reason: 'empty' })
    expect(normaliseBarcode('abc123')).toEqual({ ok: false, reason: 'not-digits' })
    expect(normaliseBarcode('12345')).toEqual({ ok: false, reason: 'bad-length' })
    expect(normaliseBarcode('12345678901234')).toEqual({ ok: false, reason: 'bad-length' })
  })
})
