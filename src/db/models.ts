import type { Recipe } from '../core/recipe'
import type { SavedItem } from '../core/savedMeal'

export type Unit = 'g' | 'ml'
export type FoodState = 'as-sold' | 'dry' | 'cooked'
export type ProductSource = 'manual' | 'openfoodfacts' | 'label-photo'

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const
export type MealType = (typeof MEAL_TYPES)[number]

export interface Product {
  id: string
  name: string
  /** Carbs are per 100 of this unit. We never convert between g and ml. */
  unit: Unit
  /** Label only (as sold, dry, cooked). We never convert between states. */
  state: FoodState
  /** Carbohydrate per 100 g / 100 ml. null = not known. Never defaults to 0. */
  carbsPer100: number | null
  /** Optional, shown on the product screen only. Not used in any calculation. */
  kcalPer100: number | null
  /** True only after an adult checked the carbs value. Needed before use in a meal. */
  confirmed: boolean
  confirmedAt: number | null
  favourite: boolean
  atHome: boolean
  barcode: string | null
  imageUrl: string | null
  source: ProductSource
  /** Set for a homemade dish: its ingredients. The carbs per 100 g are calculated from them. */
  recipe?: Recipe | null
  createdAt: number
  updatedAt: number
}

/** A meal target typed in by the family. There are no default targets. */
export interface MealTarget {
  mealType: MealType
  carbs: number
}

/** A meal worth repeating. Amounts to weigh are worked out again from the target each time. */
export interface SavedMeal {
  id: string
  name: string
  /** Which meal it was made for. Loading it opens that meal, with that meal's target. */
  mealType: MealType
  items: SavedItem[]
  createdAt: number
  updatedAt: number
}
