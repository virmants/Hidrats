/**
 * Turns the meal the user is putting together on screen into a result.
 * Pure code: no React, no storage. The screens only display what comes out of here.
 */

import {
  computeMeal,
  isUsable,
  roundMealForDisplay,
  type DisplayMeal,
  type MealFood,
} from './calc'
import { parseAmount, type ParseFailure } from './parse'

export interface DraftItem {
  /** Unique within the draft. */
  key: string
  productId: string
  /** Exactly what is in the amount field. Empty means "not entered", never 0. */
  amountText: string
}

export interface MealDraft {
  items: DraftItem[]
  /** Key of the item that fills the rest of the target, or null. */
  fillerKey: string | null
}

export interface ResultLine {
  key: string
  isFiller: boolean
  /** Amount to weigh, rounded for display. */
  amount: number
  /** Carbs of that amount, rounded for display. */
  carbs: number
}

export type DraftEvaluation =
  | { kind: 'no-target' }
  | { kind: 'empty' }
  /** Some food has no confirmed carb value (or was deleted). */
  | { kind: 'unusable'; keys: string[] }
  /** Some amount is empty or invalid. */
  | { kind: 'incomplete'; amountErrors: Record<string, ParseFailure> }
  | { kind: 'filler-without-carbs'; key: string }
  | { kind: 'over-target'; excess: number; fixedCarbs: number }
  | { kind: 'ok'; lines: ResultLine[]; display: DisplayMeal }

export function evaluateDraft(
  draft: MealDraft,
  foods: ReadonlyMap<string, MealFood>,
  target: number | null,
): DraftEvaluation {
  if (target === null) return { kind: 'no-target' }
  if (draft.items.length === 0) return { kind: 'empty' }

  const unusable = draft.items
    .filter((item) => {
      const food = foods.get(item.productId)
      return !food || !isUsable(food)
    })
    .map((item) => item.key)
  if (unusable.length > 0) return { kind: 'unusable', keys: unusable }

  const fillerItem = draft.items.find((item) => item.key === draft.fillerKey) ?? null
  const fixedItems = draft.items.filter((item) => item !== fillerItem)

  const amountErrors: Record<string, ParseFailure> = {}
  const fixed = []
  for (const item of fixedItems) {
    const parsed = parseAmount(item.amountText)
    if (!parsed.ok) amountErrors[item.key] = parsed.reason
    else fixed.push({ food: foods.get(item.productId)!, amount: parsed.value })
  }
  if (Object.keys(amountErrors).length > 0) return { kind: 'incomplete', amountErrors }

  const result = computeMeal({
    target,
    fixed,
    filler: fillerItem ? foods.get(fillerItem.productId)! : null,
  })

  switch (result.status) {
    case 'over-target':
      return { kind: 'over-target', excess: result.excess, fixedCarbs: result.fixedCarbs }
    case 'error':
      if (result.problem === 'filler-without-carbs' && fillerItem) {
        return { kind: 'filler-without-carbs', key: fillerItem.key }
      }
      if (result.problem === 'invalid-target') return { kind: 'no-target' }
      // Other problems were ruled out by the checks above.
      return { kind: 'incomplete', amountErrors: {} }
    case 'ok': {
      const display = roundMealForDisplay(result)
      const lines: ResultLine[] = fixedItems.map((item, i) => ({
        key: item.key,
        isFiller: false,
        amount: display.fixed[i].amount,
        carbs: display.fixed[i].carbs,
      }))
      if (fillerItem && display.filler) {
        lines.push({
          key: fillerItem.key,
          isFiller: true,
          amount: display.filler.amount,
          carbs: display.filler.carbs,
        })
      }
      // Show lines in the order the user added them.
      const order = new Map(draft.items.map((item, i) => [item.key, i]))
      lines.sort((a, b) => order.get(a.key)! - order.get(b.key)!)
      return { kind: 'ok', lines, display }
    }
  }
}
