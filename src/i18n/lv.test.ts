import { describe, expect, it } from 'vitest'
import { formatNumber, lv, plural } from './lv'

const g = lv.units.gram

describe('Latvian plurals', () => {
  it.each([
    [0, 'gramu'],
    [1, 'grams'],
    [2, 'grami'],
    [5, 'grami'],
    [9, 'grami'],
    [10, 'gramu'],
    [11, 'gramu'],
    [12, 'gramu'],
    [19, 'gramu'],
    [20, 'gramu'],
    [21, 'grams'],
    [22, 'grami'],
    [100, 'gramu'],
    [101, 'grams'],
    [111, 'gramu'],
  ])('%d -> %s', (n, word) => {
    expect(plural(n, g)).toBe(word)
  })
})

describe('number formatting', () => {
  it('uses a decimal comma and drops trailing zeros', () => {
    expect(formatNumber(12.5)).toBe('12,5')
    expect(formatNumber(12)).toBe('12')
    expect(formatNumber(1234.56, 1)).toBe('1234,6')
  })
})
