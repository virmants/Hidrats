import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { MealType, Product, SavedMeal } from './models'

/** `undefined` while loading for the first time. */
export function useProducts(): Product[] | undefined {
  return useLiveQuery(async () => (await db.products.toArray()).sort(byName), [])
}

export function useSavedMeals(): SavedMeal[] | undefined {
  return useLiveQuery(async () => (await db.savedMeals.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'lv')), [])
}

export type Targets = Partial<Record<MealType, number>>

export function useTargets(): Targets | undefined {
  return useLiveQuery(async () => {
    const rows = await db.targets.toArray()
    const targets: Targets = {}
    for (const row of rows) targets[row.mealType] = row.carbs
    return targets
  }, [])
}

export function byName(a: Product, b: Product): number {
  return a.name.localeCompare(b.name, 'lv')
}

/** Lower-case and drop diacritics so "ola" finds "Ola", "ābols" is found by "abols". */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}
