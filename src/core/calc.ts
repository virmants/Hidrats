/**
 * Carbohydrate arithmetic for a meal.
 *
 * Scope: food, amounts and carbohydrate only. Nothing here knows about insulin or glucose.
 *
 * "amount" is grams, or millilitres for liquids. A food's carbs are always per 100 of the
 * same unit it is measured in, so no ml <-> g or dry <-> cooked conversion exists here.
 * Full precision is kept everywhere; rounding happens only in `roundMealForDisplay`.
 */

import { MAX_AMOUNT, MAX_CARBS_PER_100, MAX_TARGET } from './parse'

/** Tolerance for floating point noise only (0.1 + 0.2 !== 0.3). */
const EPSILON = 1e-9

export interface MealFood {
  /** Carbohydrate per 100 g / 100 ml. `null` means unknown. Unknown is never treated as 0. */
  carbsPer100: number | null
  /** True only after an adult checked the value against the package. */
  confirmed: boolean
}

export interface FixedItem {
  food: MealFood
  amount: number
}

/** A food may only be used in a meal when it has a real value and an adult confirmed it. */
export function isUsable(food: MealFood): boolean {
  const c = food.carbsPer100
  return (
    food.confirmed &&
    c !== null &&
    Number.isFinite(c) &&
    c >= 0 &&
    c <= MAX_CARBS_PER_100
  )
}

/** Carbs in a food = amount × carbs per 100 ÷ 100. */
export function carbsInFood(amount: number, carbsPer100: number): number {
  return (amount * carbsPer100) / 100
}

export type FillResult =
  | { kind: 'ok'; amount: number }
  | { kind: 'over-target'; excess: number }
  | { kind: 'filler-without-carbs' }
  | { kind: 'invalid' }

/**
 * Amount of the filling food = (target − carbs of fixed foods) ÷ carbs per 100 × 100.
 * Never returns a negative amount.
 */
export function fillAmount(
  target: number,
  fixedCarbs: number,
  fillerCarbsPer100: number,
): FillResult {
  if (![target, fixedCarbs, fillerCarbsPer100].every(Number.isFinite)) return { kind: 'invalid' }
  if (target <= 0 || fixedCarbs < 0 || fillerCarbsPer100 < 0) return { kind: 'invalid' }

  if (fixedCarbs > target + EPSILON) return { kind: 'over-target', excess: fixedCarbs - target }
  if (fillerCarbsPer100 === 0) return { kind: 'filler-without-carbs' }

  const remaining = Math.max(0, target - fixedCarbs)
  return { kind: 'ok', amount: (remaining / fillerCarbsPer100) * 100 }
}

export interface MealLine {
  amount: number
  carbsPer100: number
  carbs: number
}

export type MealProblem =
  | 'invalid-target'
  | 'invalid-amount'
  | 'unusable-food' //          missing or unconfirmed carb value
  | 'filler-without-carbs' //   the filling food has 0 carbs

export type MealResult =
  | {
      status: 'ok'
      target: number
      fixed: MealLine[]
      filler: MealLine | null
      totalCarbs: number
    }
  | {
      /** The fixed foods alone already pass the target. No filler amount is produced. */
      status: 'over-target'
      target: number
      fixed: MealLine[]
      fixedCarbs: number
      excess: number
    }
  | {
      status: 'error'
      problem: MealProblem
      /** Position of the offending food in `fixed`, or -1 for the filler / the target. */
      index: number
    }

/**
 * Work out a meal.
 * - `fixed`: foods with an amount chosen by the user.
 * - `filler`: optional food whose amount fills whatever is left of the target.
 */
export function computeMeal(input: {
  target: number
  fixed: FixedItem[]
  filler?: MealFood | null
}): MealResult {
  const { target, fixed, filler = null } = input

  if (!Number.isFinite(target) || target <= 0 || target > MAX_TARGET) {
    return { status: 'error', problem: 'invalid-target', index: -1 }
  }

  const lines: MealLine[] = []
  for (let i = 0; i < fixed.length; i++) {
    const { food, amount } = fixed[i]
    if (!isUsable(food)) return { status: 'error', problem: 'unusable-food', index: i }
    if (!Number.isFinite(amount) || amount < 0 || amount > MAX_AMOUNT) {
      return { status: 'error', problem: 'invalid-amount', index: i }
    }
    const carbsPer100 = food.carbsPer100 as number
    lines.push({ amount, carbsPer100, carbs: carbsInFood(amount, carbsPer100) })
  }

  if (filler !== null && !isUsable(filler)) {
    return { status: 'error', problem: 'unusable-food', index: -1 }
  }

  const fixedCarbs = lines.reduce((sum, l) => sum + l.carbs, 0)

  if (fixedCarbs > target + EPSILON) {
    return { status: 'over-target', target, fixed: lines, fixedCarbs, excess: fixedCarbs - target }
  }

  if (filler === null) {
    return { status: 'ok', target, fixed: lines, filler: null, totalCarbs: fixedCarbs }
  }

  const fillerCarbsPer100 = filler.carbsPer100 as number
  const fill = fillAmount(target, fixedCarbs, fillerCarbsPer100)
  if (fill.kind === 'filler-without-carbs') {
    return { status: 'error', problem: 'filler-without-carbs', index: -1 }
  }
  if (fill.kind !== 'ok') {
    // 'invalid' cannot happen after the checks above; 'over-target' was handled already.
    return { status: 'error', problem: 'invalid-target', index: -1 }
  }

  const fillerLine: MealLine = {
    amount: fill.amount,
    carbsPer100: fillerCarbsPer100,
    carbs: carbsInFood(fill.amount, fillerCarbsPer100),
  }
  return {
    status: 'ok',
    target,
    fixed: lines,
    filler: fillerLine,
    totalCarbs: fixedCarbs + fillerLine.carbs,
  }
}

/* ------------------------------------------------------------------ */
/* Display rounding                                                    */
/* ------------------------------------------------------------------ */

/** Round half up at a given number of decimals, tolerant of binary floating point noise. */
export function roundHalfUp(value: number, decimals = 0): number {
  const factor = 10 ** decimals
  return Math.round(value * factor + EPSILON) / factor
}

export interface DisplayLine {
  /** Amount to weigh, rounded to the scale step. */
  amount: number
  /** Carbs of that rounded amount, 1 decimal. */
  carbs: number
}

export interface DisplayMeal {
  fixed: DisplayLine[]
  filler: DisplayLine | null
  /** Carbs of the amounts as shown (after rounding), 1 decimal. */
  totalCarbs: number
  /** shown total − target, 1 decimal. Positive means a little above the target. */
  differenceFromTarget: number
}

/**
 * Round a computed meal for the screen.
 * Amounts are rounded to `step` (default 1 g, the usual kitchen scale). The total is then
 * recomputed from the rounded amounts, so the number shown is what the plate really holds.
 */
export function roundMealForDisplay(
  meal: Extract<MealResult, { status: 'ok' }>,
  step = 1,
): DisplayMeal {
  const toStep = (amount: number) => Math.round(amount / step + EPSILON) * step
  const show = (line: MealLine): DisplayLine & { exact: number } => {
    const amount = toStep(line.amount)
    const exact = carbsInFood(amount, line.carbsPer100)
    return { amount: roundHalfUp(amount, 3), carbs: roundHalfUp(exact, 1), exact }
  }

  const fixed = meal.fixed.map(show)
  const filler = meal.filler ? show(meal.filler) : null
  const exactTotal = fixed.reduce((s, l) => s + l.exact, 0) + (filler ? filler.exact : 0)
  const totalCarbs = roundHalfUp(exactTotal, 1)

  return {
    fixed: fixed.map(({ amount, carbs }) => ({ amount, carbs })),
    filler: filler ? { amount: filler.amount, carbs: filler.carbs } : null,
    totalCarbs,
    differenceFromTarget: roundHalfUp(exactTotal - meal.target, 1),
  }
}
