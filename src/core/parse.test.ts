import { describe, expect, it } from 'vitest'
import {
  parseAmount,
  parseCarbsPer100,
  parseDecimal,
  parseTarget,
} from './parse'

const ok = (value: number) => ({ ok: true, value })
const fail = (reason: string) => ({ ok: false, reason })

describe('decimal separator: comma and point both work', () => {
  it.each([
    ['12', 12],
    ['12.5', 12.5],
    ['12,5', 12.5],
    ['0,5', 0.5],
    ['.5', 0.5],
    [',5', 0.5],
    ['12,', 12],
    ['  7,25  ', 7.25],
    [' 7,25', 7.25], // non-breaking space from a phone keyboard
  ])('%j -> %d', (text, value) => {
    expect(parseDecimal(text)).toEqual(ok(value))
  })

  it.each(['abc', '12a', '1,2,3', '1.2.3', '1.000,5', '1 000', '1e3', '--5', '+5', ',', '.', '12,5 g'])(
    'rejects %j',
    (text) => {
      expect(parseDecimal(text)).toEqual(fail('not-a-number'))
    },
  )

  it('empty is empty, never 0', () => {
    expect(parseDecimal('')).toEqual(fail('empty'))
    expect(parseDecimal('   ')).toEqual(fail('empty'))
  })

  it('recognises a minus sign, including the typographic one', () => {
    expect(parseDecimal('-3')).toEqual(fail('negative'))
    expect(parseDecimal('−3,5')).toEqual(fail('negative'))
  })
})

describe('carbohydrate per 100 g: 0 to 100 only', () => {
  it('accepts the boundaries', () => {
    expect(parseCarbsPer100('0')).toEqual(ok(0))
    expect(parseCarbsPer100('100')).toEqual(ok(100))
    expect(parseCarbsPer100('99,9')).toEqual(ok(99.9))
  })

  it('rejects below 0', () => {
    expect(parseCarbsPer100('-0,1')).toEqual(fail('negative'))
    expect(parseCarbsPer100('-1')).toEqual(fail('negative'))
  })

  it('rejects above 100', () => {
    expect(parseCarbsPer100('100,01')).toEqual(fail('above-max'))
    expect(parseCarbsPer100('250')).toEqual(fail('above-max'))
  })

  it('an empty field stays empty and is not turned into 0', () => {
    expect(parseCarbsPer100('')).toEqual(fail('empty'))
  })
})

describe('amounts and targets', () => {
  it('amount: 0 allowed, negative and silly values rejected', () => {
    expect(parseAmount('0')).toEqual(ok(0))
    expect(parseAmount('125,5')).toEqual(ok(125.5))
    expect(parseAmount('-5')).toEqual(fail('negative'))
    expect(parseAmount('99999')).toEqual(fail('above-max'))
  })

  it('target: must be above 0, empty is empty', () => {
    expect(parseTarget('45')).toEqual(ok(45))
    expect(parseTarget('37,5')).toEqual(ok(37.5))
    expect(parseTarget('0')).toEqual(fail('zero'))
    expect(parseTarget('-10')).toEqual(fail('negative'))
    expect(parseTarget('')).toEqual(fail('empty'))
    expect(parseTarget('1000')).toEqual(fail('above-max'))
  })
})
