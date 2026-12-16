import { describe, expect, it } from 'vitest'
import type { MealFood } from './calc'
import { evaluateDraft, type DraftItem, type MealDraft } from './draft'

const foods = new Map<string, MealFood>([
  ['bread', { carbsPer100: 45, confirmed: true }],
  ['milk', { carbsPer100: 5, confirmed: true }],
  ['porridge', { carbsPer100: 12, confirmed: true }],
  ['cheese', { carbsPer100: 0, confirmed: true }],
  ['unchecked', { carbsPer100: 20, confirmed: false }],
  ['unknown', { carbsPer100: null, confirmed: false }],
])

const item = (key: string, productId: string, amountText = ''): DraftItem => ({ key, productId, amountText })
const draft = (items: DraftItem[], fillerKey: string | null = null): MealDraft => ({ items, fillerKey })

describe('evaluateDraft', () => {
  it('needs a target, which is never invented', () => {
    expect(evaluateDraft(draft([item('a', 'bread', '50')]), foods, null)).toEqual({ kind: 'no-target' })
  })

  it('an empty meal', () => {
    expect(evaluateDraft(draft([]), foods, 45)).toEqual({ kind: 'empty' })
  })

  it('refuses unconfirmed and unknown foods, naming them', () => {
    const r = evaluateDraft(
      draft([item('a', 'bread', '50'), item('b', 'unchecked', '50'), item('c', 'unknown', '50')]),
      foods,
      45,
    )
    expect(r).toEqual({ kind: 'unusable', keys: ['b', 'c'] })
  })

  it('treats a deleted product as unusable', () => {
    expect(evaluateDraft(draft([item('a', 'gone', '50')]), foods, 45)).toEqual({
      kind: 'unusable',
      keys: ['a'],
    })
  })

  it('an empty amount is "incomplete", never 0', () => {
    const r = evaluateDraft(draft([item('a', 'bread', ''), item('b', 'milk', '200')]), foods, 45)
    expect(r).toEqual({ kind: 'incomplete', amountErrors: { a: 'empty' } })
  })

  it('reports invalid amounts per item', () => {
    const r = evaluateDraft(draft([item('a', 'bread', 'abc'), item('b', 'milk', '-3')]), foods, 45)
    expect(r).toEqual({ kind: 'incomplete', amountErrors: { a: 'not-a-number', b: 'negative' } })
  })

  it('accepts a comma in amounts', () => {
    const r = evaluateDraft(draft([item('a', 'bread', '50,5')]), foods, 45)
    expect(r.kind).toBe('ok')
    if (r.kind === 'ok') expect(r.lines[0].amount).toBe(51) // 50,5 g shown to the nearest gram
  })

  it('fixed foods only: shows what the plate holds', () => {
    // 60 g bread = 27 g carbs, 200 ml milk = 10 g carbs -> 37
    const r = evaluateDraft(draft([item('a', 'bread', '60'), item('b', 'milk', '200')]), foods, 45)
    expect(r.kind).toBe('ok')
    if (r.kind === 'ok') {
      expect(r.display.totalCarbs).toBe(37)
      expect(r.display.differenceFromTarget).toBe(-8)
      expect(r.lines.map((l) => [l.key, l.amount, l.carbs, l.isFiller])).toEqual([
        ['a', 60, 27, false],
        ['b', 200, 10, false],
      ])
    }
  })

  it('one food fills the rest, and lines stay in the order they were added', () => {
    // target 45; bread 40 g = 18 g; porridge fills 27 g carbs -> 225 g
    const r = evaluateDraft(
      draft([item('p', 'porridge'), item('a', 'bread', '40')], 'p'),
      foods,
      45,
    )
    expect(r.kind).toBe('ok')
    if (r.kind === 'ok') {
      expect(r.lines.map((l) => l.key)).toEqual(['p', 'a'])
      expect(r.lines[0]).toEqual({ key: 'p', isFiller: true, amount: 225, carbs: 27 })
      expect(r.display.totalCarbs).toBe(45)
      expect(r.display.differenceFromTarget).toBe(0)
    }
  })

  it('the filling food needs no amount typed', () => {
    const r = evaluateDraft(draft([item('p', 'porridge', '')], 'p'), foods, 30)
    expect(r.kind).toBe('ok')
  })

  it('fixed foods above the target: says so, gives no filler amount', () => {
    const r = evaluateDraft(
      draft([item('a', 'bread', '200'), item('p', 'porridge')], 'p'), // 90 g carbs
      foods,
      45,
    )
    expect(r.kind).toBe('over-target')
    if (r.kind === 'over-target') {
      expect(r.excess).toBeCloseTo(45, 10)
      expect('lines' in r).toBe(false)
    }
  })

  it('a food with 0 carbs cannot be the filling food', () => {
    const r = evaluateDraft(draft([item('c', 'cheese')], 'c'), foods, 30)
    expect(r).toEqual({ kind: 'filler-without-carbs', key: 'c' })
  })

  it('a food with 0 carbs is fine as a fixed food', () => {
    const r = evaluateDraft(draft([item('c', 'cheese', '30'), item('p', 'porridge')], 'p'), foods, 30)
    expect(r.kind).toBe('ok')
  })
})
