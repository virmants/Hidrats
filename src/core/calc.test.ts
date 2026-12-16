import { describe, expect, it } from 'vitest'
import {
  carbsInFood,
  computeMeal,
  fillAmount,
  isUsable,
  roundHalfUp,
  roundMealForDisplay,
  type MealFood,
  type MealResult,
} from './calc'

const food = (carbsPer100: number | null, confirmed = true): MealFood => ({ carbsPer100, confirmed })
type Ok = Extract<MealResult, { status: 'ok' }>
const asOk = (r: MealResult): Ok => {
  expect(r.status).toBe('ok')
  return r as Ok
}

describe('carbs in a food = amount × carbs per 100 ÷ 100', () => {
  it('basic cases', () => {
    expect(carbsInFood(150, 12)).toBe(18)
    expect(carbsInFood(0, 55)).toBe(0)
    expect(carbsInFood(100, 100)).toBe(100)
    expect(carbsInFood(40, 70)).toBeCloseTo(28, 10)
  })

  it('works the same for millilitres: the unit is just the unit', () => {
    // 200 ml of a drink with 5 g carbs per 100 ml. No ml <-> g conversion exists.
    expect(carbsInFood(200, 5)).toBe(10)
  })
})

describe('a missing carb value is never 0', () => {
  it('null is not usable, even if "confirmed" is set', () => {
    expect(isUsable(food(null, true))).toBe(false)
    expect(isUsable(food(null, false))).toBe(false)
  })

  it('a real value is not usable until an adult confirmed it', () => {
    expect(isUsable(food(12, false))).toBe(false)
    expect(isUsable(food(12, true))).toBe(true)
  })

  it('a confirmed 0 is a real value and is usable (as a fixed food)', () => {
    expect(isUsable(food(0, true))).toBe(true)
  })

  it('out-of-range or non-finite values are not usable', () => {
    expect(isUsable(food(-1))).toBe(false)
    expect(isUsable(food(100.1))).toBe(false)
    expect(isUsable(food(Number.NaN))).toBe(false)
    expect(isUsable(food(Number.POSITIVE_INFINITY))).toBe(false)
  })

  it('a meal refuses a food without a confirmed value, instead of counting it as 0', () => {
    const r = computeMeal({
      target: 40,
      fixed: [
        { food: food(20), amount: 100 },
        { food: food(null), amount: 100 },
      ],
    })
    expect(r).toEqual({ status: 'error', problem: 'unusable-food', index: 1 })
  })

  it('a meal refuses an unconfirmed fixed food', () => {
    const r = computeMeal({ target: 40, fixed: [{ food: food(20, false), amount: 100 }] })
    expect(r).toEqual({ status: 'error', problem: 'unusable-food', index: 0 })
  })

  it('a meal refuses an unusable filling food', () => {
    expect(computeMeal({ target: 40, fixed: [], filler: food(null) })).toEqual({
      status: 'error',
      problem: 'unusable-food',
      index: -1,
    })
    expect(computeMeal({ target: 40, fixed: [], filler: food(30, false) })).toEqual({
      status: 'error',
      problem: 'unusable-food',
      index: -1,
    })
  })
})

describe('grams of the filling food', () => {
  it('(target − fixed carbs) ÷ carbs per 100 × 100', () => {
    // target 60, fixed 24 -> 36 left; filler 12 g per 100 g -> 300 g
    expect(fillAmount(60, 24, 12)).toEqual({ kind: 'ok', amount: 300 })
    expect(fillAmount(45, 0, 75)).toEqual({ kind: 'ok', amount: 60 })
  })

  it('end to end: fixed foods plus one filling food hit the target', () => {
    const r = asOk(
      computeMeal({
        target: 60,
        fixed: [{ food: food(20), amount: 120 }], // 24 g carbs
        filler: food(12),
      }),
    )
    expect(r.filler?.amount).toBeCloseTo(300, 10)
    expect(r.totalCarbs).toBeCloseTo(60, 10)
  })

  it('fixed foods exactly at the target leave 0 of the filler, not a negative number', () => {
    const r = asOk(computeMeal({ target: 24, fixed: [{ food: food(20), amount: 120 }], filler: food(12) }))
    expect(r.filler?.amount).toBe(0)
  })

  it('floating point noise does not tip an exact match into "over target"', () => {
    // 0.1 + 0.2 is 0.30000000000000004 in binary floating point
    const r = computeMeal({
      target: 0.3,
      fixed: [
        { food: food(10), amount: 1 },
        { food: food(10), amount: 2 },
      ],
      filler: food(50),
    })
    expect(r.status).toBe('ok')
  })

  it('no filler: just the total, and under the target is fine', () => {
    const r = asOk(computeMeal({ target: 60, fixed: [{ food: food(20), amount: 100 }] }))
    expect(r.filler).toBeNull()
    expect(r.totalCarbs).toBe(20)
  })

  it('an empty meal with a filler uses the whole target', () => {
    const r = asOk(computeMeal({ target: 30, fixed: [], filler: food(15) }))
    expect(r.filler?.amount).toBeCloseTo(200, 10)
  })
})

describe('fixed foods already above the target', () => {
  it('is reported as over-target with the excess, and no filler amount', () => {
    const r = computeMeal({
      target: 30,
      fixed: [{ food: food(50), amount: 100 }], // 50 g carbs
      filler: food(10),
    })
    expect(r.status).toBe('over-target')
    if (r.status === 'over-target') {
      expect(r.excess).toBeCloseTo(20, 10)
      expect(r.fixedCarbs).toBeCloseTo(50, 10)
      expect('filler' in r).toBe(false)
    }
  })

  it('is reported even when there is no filling food', () => {
    expect(computeMeal({ target: 10, fixed: [{ food: food(50), amount: 100 }] }).status).toBe('over-target')
  })

  it('fillAmount never returns negative grams', () => {
    expect(fillAmount(30, 50, 10)).toEqual({ kind: 'over-target', excess: 20 })
  })

  it('property check: any successful result has no negative amounts', () => {
    let seed = 12345
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296
      return seed / 4294967296
    }
    for (let i = 0; i < 2000; i++) {
      const r = computeMeal({
        target: 1 + rand() * 120,
        fixed: [
          { food: food(rand() * 100), amount: rand() * 400 },
          { food: food(rand() * 100), amount: rand() * 400 },
        ],
        filler: food(0.1 + rand() * 99.9),
      })
      if (r.status === 'ok') {
        expect(r.filler!.amount).toBeGreaterThanOrEqual(0)
        r.fixed.forEach((l) => expect(l.amount).toBeGreaterThanOrEqual(0))
      } else {
        expect(r.status).toBe('over-target')
      }
    }
  })
})

describe('a food with 0 carbs cannot be the filling food', () => {
  it('fillAmount says so instead of dividing by zero', () => {
    expect(fillAmount(30, 0, 0)).toEqual({ kind: 'filler-without-carbs' })
  })

  it('computeMeal says so', () => {
    expect(computeMeal({ target: 30, fixed: [], filler: food(0) })).toEqual({
      status: 'error',
      problem: 'filler-without-carbs',
      index: -1,
    })
  })

  it('but a 0-carb food is fine as a fixed food', () => {
    const r = asOk(
      computeMeal({
        target: 30,
        fixed: [{ food: food(0), amount: 200 }],
        filler: food(15),
      }),
    )
    expect(r.fixed[0].carbs).toBe(0)
    expect(r.filler?.amount).toBeCloseTo(200, 10)
  })
})

describe('invalid input to the meal', () => {
  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY, 501])('target %s is rejected', (target) => {
    expect(computeMeal({ target, fixed: [] })).toEqual({
      status: 'error',
      problem: 'invalid-target',
      index: -1,
    })
  })

  it.each([-1, Number.NaN, 5001])('amount %s is rejected', (amount) => {
    expect(computeMeal({ target: 30, fixed: [{ food: food(10), amount }] })).toEqual({
      status: 'error',
      problem: 'invalid-amount',
      index: 0,
    })
  })
})

describe('full precision inside, rounding only for display', () => {
  it('computeMeal does not round', () => {
    const r = asOk(computeMeal({ target: 50, fixed: [], filler: food(30) }))
    expect(r.filler?.amount).toBeCloseTo(166.6666666667, 9)
    expect(r.filler?.amount).not.toBe(167)
    expect(r.totalCarbs).toBeCloseTo(50, 10)
  })

  it('roundHalfUp rounds .5 upwards even with binary noise', () => {
    expect(roundHalfUp(1.005, 2)).toBe(1.01)
    expect(roundHalfUp(2.5)).toBe(3)
    expect(roundHalfUp(0.15, 1)).toBe(0.2)
    expect(roundHalfUp(33.349, 1)).toBe(33.3)
  })

  it('the shown total is computed from the rounded amounts, not the original ones', () => {
    // filler: 166.67 g of a 30 g/100 g food. Shown as 167 g -> 50.1 g carbs, not 50.0.
    const r = asOk(computeMeal({ target: 50, fixed: [], filler: food(30) }))
    const d = roundMealForDisplay(r)
    expect(d.filler).toEqual({ amount: 167, carbs: 50.1 })
    expect(d.totalCarbs).toBe(50.1)
    expect(d.differenceFromTarget).toBe(0.1)
  })

  it('a finer scale step keeps the total closer', () => {
    const r = asOk(computeMeal({ target: 50, fixed: [], filler: food(30) }))
    const d = roundMealForDisplay(r, 0.1)
    expect(d.filler?.amount).toBe(166.7)
    expect(d.totalCarbs).toBe(50)
  })

  it('total is the true sum of the rounded amounts, not a sum of rounded line values', () => {
    // 33 g × 10/100 = 3.3 and 35 g × 10/100 = 3.5 each; use values that sit on .x5 boundaries
    const r = asOk(
      computeMeal({
        target: 50,
        fixed: [
          { food: food(15), amount: 10 }, // 1.5
          { food: food(15), amount: 10 }, // 1.5
          { food: food(15), amount: 10 }, // 1.5
        ],
      }),
    )
    const d = roundMealForDisplay(r)
    expect(d.totalCarbs).toBe(4.5)
  })

  it('an exact meal shows a difference of 0', () => {
    const r = asOk(computeMeal({ target: 30, fixed: [], filler: food(15) }))
    const d = roundMealForDisplay(r)
    expect(d.filler).toEqual({ amount: 200, carbs: 30 })
    expect(d.differenceFromTarget).toBe(0)
  })
})
