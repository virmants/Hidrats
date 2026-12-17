/**
 * Homemade dishes: carbohydrate per 100 g of the cooked dish, from its ingredients.
 *
 * carbs per 100 g = (sum of ingredient carbs) / cooked weight x 100
 *
 * Each ingredient's carbs come from its own per-100 value and its own unit. Nothing is converted
 * between g and ml, or between dry and cooked: the cooked weight of the whole dish is weighed.
 */

import { carbsInFood, isUsable, type MealFood } from './calc'
import { MAX_AMOUNT, MAX_CARBS_PER_100 } from './parse'

export interface RecipeIngredient {
  productId: string
  /** Name when the ingredient was added, so the recipe is still readable if the product is deleted. */
  name: string
  /** Grams, or millilitres for liquids. */
  amount: number
  /** The ingredient's carbs per 100 when the dish was saved. Used to notice later changes. */
  carbsPer100: number
}

export interface Recipe {
  ingredients: RecipeIngredient[]
  /** Weight of the finished dish in grams. */
  cookedWeight: number
}

export type DishProblem =
  | 'no-ingredients'
  | 'bad-cooked-weight'
  | 'unusable-ingredient' //  missing, unchecked or deleted
  | 'bad-amount'
  | 'above-100' //           more than 100 g of carbs in 100 g: the cooked weight is surely too low

export type DishResult =
  | { ok: true; carbsPer100: number; totalCarbs: number }
  | { ok: false; problem: DishProblem; index: number }

export function dishCarbs(
  lines: { amount: number; food: MealFood | undefined }[],
  cookedWeight: number,
): DishResult {
  if (lines.length === 0) return { ok: false, problem: 'no-ingredients', index: -1 }
  if (!Number.isFinite(cookedWeight) || cookedWeight <= 0 || cookedWeight > MAX_AMOUNT * 10) {
    return { ok: false, problem: 'bad-cooked-weight', index: -1 }
  }
  let total = 0
  for (let i = 0; i < lines.length; i++) {
    const { amount, food } = lines[i]
    if (!food || !isUsable(food)) return { ok: false, problem: 'unusable-ingredient', index: i }
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
      return { ok: false, problem: 'bad-amount', index: i }
    }
    total += carbsInFood(amount, food.carbsPer100 as number)
  }
  const carbsPer100 = (total / cookedWeight) * 100
  if (carbsPer100 > MAX_CARBS_PER_100) return { ok: false, problem: 'above-100', index: -1 }
  return { ok: true, carbsPer100, totalCarbs: total }
}

/** True when an ingredient's carbs now differ from what the dish was calculated with, or it is gone. */
export function recipeIsStale(
  recipe: Recipe,
  current: ReadonlyMap<string, { carbsPer100: number | null }>,
): boolean {
  return recipe.ingredients.some((i) => {
    const now = current.get(i.productId)
    return !now || now.carbsPer100 !== i.carbsPer100
  })
}
