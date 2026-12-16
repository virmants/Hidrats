import type { MealDraft } from '../core/draft'
import type { MealType } from '../db/models'

/** What is being put together right now. Lives in App so it survives switching tabs. */
export interface MealState {
  mealType: MealType
  draft: MealDraft
}

export function initialMealState(now = new Date()): MealState {
  // Only picks which meal is highlighted at first. The target always comes from Settings.
  const hour = now.getHours()
  const mealType: MealType = hour < 10 ? 'breakfast' : hour < 15 ? 'lunch' : hour < 20 ? 'dinner' : 'snack'
  return { mealType, draft: { items: [], fillerKey: null } }
}
