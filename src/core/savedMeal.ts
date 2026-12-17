/**
 * Saved meals: the foods of a meal and which one fills the rest, but not the finished weights.
 * The amounts to weigh are worked out again each time from the target that is set at that moment.
 */

import { isUsable, type MealFood } from './calc'
import type { DraftItem, MealDraft } from './draft'

export interface SavedItem {
  productId: string
  /** Name when saved, so the meal is readable even if the product is gone. */
  name: string
  /** What was typed in the amount field. Empty for the food that fills the rest. */
  amountText: string
  isFiller: boolean
}

export function toSavedItems(draft: MealDraft, nameOf: (productId: string) => string): SavedItem[] {
  return draft.items.map((item) => ({
    productId: item.productId,
    name: nameOf(item.productId),
    amountText: item.key === draft.fillerKey ? '' : item.amountText.trim(),
    isFiller: item.key === draft.fillerKey,
  }))
}

export function draftFromSaved(items: SavedItem[], newKey: () => string): MealDraft {
  const draftItems: DraftItem[] = items.map((i) => ({
    key: newKey(),
    productId: i.productId,
    amountText: i.amountText,
  }))
  const fillerIndex = items.findIndex((i) => i.isFiller)
  return { items: draftItems, fillerKey: fillerIndex >= 0 ? draftItems[fillerIndex].key : null }
}

export interface Availability {
  /** Foods that are deleted or not checked: the meal cannot be loaded until they are fixed. */
  problems: string[]
  /** Every food exists, is checked, and is marked as at home. */
  allAtHome: boolean
}

export function availability(
  items: SavedItem[],
  products: ReadonlyMap<string, MealFood & { atHome: boolean }>,
): Availability {
  const problems: string[] = []
  let allAtHome = items.length > 0
  for (const item of items) {
    const food = products.get(item.productId)
    if (!food || !isUsable(food)) problems.push(item.name)
    if (!food?.atHome) allAtHome = false
  }
  return { problems, allAtHome: allAtHome && problems.length === 0 }
}
