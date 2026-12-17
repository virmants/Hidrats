/**
 * Sharing and backup files.
 *
 * Everything the app stores is plain data, so a file is just JSON. Files come from other phones
 * or from a folder, so they are treated as untrusted: every field is checked, and anything that
 * does not look right is dropped instead of being stored.
 *
 * - "share": checked products and saved meals for another family phone. Saved meals carry the
 *   products they use, and dishes carry their ingredients, so they work on the other phone.
 * - "backup": everything on this phone, including the carb targets.
 */

import { isUsable } from './calc'
import { MAX_CARBS_PER_100, MAX_KCAL_PER_100, parseTarget } from './parse'
import type { Recipe } from './recipe'
import type { SavedItem } from './savedMeal'
import { MEAL_TYPES, type MealTarget, type MealType, type Product, type SavedMeal } from '../db/models'

export const FORMAT = 'hidrats'
export const VERSION = 1
const MAX_FILE_CHARS = 8_000_000

export type BundleKind = 'share' | 'backup'

export interface Bundle {
  format: typeof FORMAT
  version: number
  kind: BundleKind
  exportedAt: number
  products: Product[]
  savedMeals: SavedMeal[]
  /** Only in backups. A shared file never carries targets. */
  targets: MealTarget[]
}

/* ------------------------------------------------------------------ */
/* Building files                                                      */
/* ------------------------------------------------------------------ */

/**
 * What goes into a share file: the chosen products and meals, plus everything they need.
 * Only checked products are shared. Personal marks (at home, favourite) are not part of it.
 */
export function buildShare(
  products: Product[],
  meals: SavedMeal[],
  chosenProductIds: ReadonlySet<string>,
  chosenMealIds: ReadonlySet<string>,
  now = Date.now(),
): Bundle {
  const byId = new Map(products.map((p) => [p.id, p]))
  const chosenMeals = meals.filter((m) => chosenMealIds.has(m.id))

  const needed = new Set(chosenProductIds)
  for (const meal of chosenMeals) for (const item of meal.items) needed.add(item.productId)
  // A dish needs its ingredients on the other phone as well.
  for (const id of [...needed]) {
    for (const ingredient of byId.get(id)?.recipe?.ingredients ?? []) needed.add(ingredient.productId)
  }

  const shared = [...needed]
    .map((id) => byId.get(id))
    .filter((p): p is Product => !!p && isUsable(p))
    .map((p) => ({ ...p, atHome: false, favourite: false }))
  return { format: FORMAT, version: VERSION, kind: 'share', exportedAt: now, products: shared, savedMeals: chosenMeals, targets: [] }
}

export function buildBackup(
  products: Product[],
  meals: SavedMeal[],
  targets: MealTarget[],
  now = Date.now(),
): Bundle {
  return { format: FORMAT, version: VERSION, kind: 'backup', exportedAt: now, products, savedMeals: meals, targets }
}

/* ------------------------------------------------------------------ */
/* Reading files                                                       */
/* ------------------------------------------------------------------ */

export type ParseProblem = 'not-json' | 'not-hidrats' | 'too-new' | 'too-big'

export type ParsedBundle =
  | { ok: true; bundle: Bundle; skipped: number }
  | { ok: false; problem: ParseProblem }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() !== '' && v.length <= max ? v : null
const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null
const time = (v: unknown, fallback: number): number => num(v, 0, 8.64e15) ?? fallback

function sanitiseRecipe(raw: unknown): Recipe | null | undefined {
  if (raw === undefined || raw === null) return undefined
  if (!isObject(raw) || !Array.isArray(raw.ingredients)) return null
  const cookedWeight = num(raw.cookedWeight, 0.001, 50000)
  if (cookedWeight === null || raw.ingredients.length === 0 || raw.ingredients.length > 100) return null
  const ingredients: Recipe['ingredients'] = []
  for (const i of raw.ingredients) {
    if (!isObject(i)) return null
    const productId = str(i.productId, 100)
    const name = str(i.name, 200)
    const amount = num(i.amount, 0.001, 50000)
    const carbsPer100 = num(i.carbsPer100, 0, MAX_CARBS_PER_100)
    if (!productId || !name || amount === null || carbsPer100 === null) return null
    ingredients.push({ productId, name, amount, carbsPer100 })
  }
  return { cookedWeight, ingredients }
}

function sanitiseProduct(raw: unknown, now: number): Product | null {
  if (!isObject(raw)) return null
  const id = str(raw.id, 100)
  const name = str(raw.name, 200)
  if (!id || !name) return null
  if (raw.unit !== 'g' && raw.unit !== 'ml') return null
  if (raw.state !== 'as-sold' && raw.state !== 'dry' && raw.state !== 'cooked') return null
  const carbsPer100 = raw.carbsPer100 === null ? null : num(raw.carbsPer100, 0, MAX_CARBS_PER_100)
  if (raw.carbsPer100 !== null && carbsPer100 === null) return null
  const kcal = raw.kcalPer100 === null || raw.kcalPer100 === undefined ? null : num(raw.kcalPer100, 0, MAX_KCAL_PER_100)
  const recipe = sanitiseRecipe(raw.recipe)
  if (recipe === null) return null
  const barcode = typeof raw.barcode === 'string' && /^\d{6,14}$/.test(raw.barcode) ? raw.barcode : null
  // Only a plain web address can be shown as a picture.
  const imageUrl = typeof raw.imageUrl === 'string' && /^https:\/\/[^\s]{1,500}$/.test(raw.imageUrl) ? raw.imageUrl : null
  const source = raw.source === 'openfoodfacts' || raw.source === 'label-photo' ? raw.source : 'manual'
  const confirmed = raw.confirmed === true && carbsPer100 !== null
  return {
    id,
    name,
    unit: raw.unit,
    state: raw.state,
    carbsPer100,
    kcalPer100: kcal,
    confirmed,
    confirmedAt: confirmed ? time(raw.confirmedAt, now) : null,
    favourite: raw.favourite === true,
    atHome: raw.atHome === true,
    barcode,
    imageUrl,
    source,
    ...(recipe ? { recipe } : {}),
    createdAt: time(raw.createdAt, now),
    updatedAt: time(raw.updatedAt, now),
  }
}

function sanitiseMeal(raw: unknown, now: number): SavedMeal | null {
  if (!isObject(raw) || !Array.isArray(raw.items)) return null
  const id = str(raw.id, 100)
  const name = str(raw.name, 200)
  if (!id || !name || !MEAL_TYPES.includes(raw.mealType as MealType)) return null
  if (raw.items.length === 0 || raw.items.length > 100) return null
  const items: SavedItem[] = []
  for (const i of raw.items) {
    if (!isObject(i)) return null
    const productId = str(i.productId, 100)
    if (!productId || typeof i.amountText !== 'string' || i.amountText.length > 20) return null
    items.push({
      productId,
      name: typeof i.name === 'string' ? i.name.slice(0, 200) : '',
      amountText: i.amountText,
      isFiller: i.isFiller === true,
    })
  }
  return { id, name, mealType: raw.mealType as MealType, items, createdAt: time(raw.createdAt, now), updatedAt: time(raw.updatedAt, now) }
}

export function parseBundle(text: string, now = Date.now()): ParsedBundle {
  if (text.length > MAX_FILE_CHARS) return { ok: false, problem: 'too-big' }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, problem: 'not-json' }
  }
  if (!isObject(raw) || raw.format !== FORMAT || (raw.kind !== 'share' && raw.kind !== 'backup')) {
    return { ok: false, problem: 'not-hidrats' }
  }
  if (typeof raw.version !== 'number' || raw.version > VERSION) return { ok: false, problem: 'too-new' }

  let skipped = 0
  const list = (value: unknown) => (Array.isArray(value) ? value : [])
  const products: Product[] = []
  for (const item of list(raw.products)) {
    const p = sanitiseProduct(item, now)
    if (p) products.push(p)
    else skipped++
  }
  const savedMeals: SavedMeal[] = []
  for (const item of list(raw.savedMeals)) {
    const m = sanitiseMeal(item, now)
    if (m) savedMeals.push(m)
    else skipped++
  }
  const targets: MealTarget[] = []
  if (raw.kind === 'backup') {
    for (const item of list(raw.targets)) {
      const parsed = isObject(item) ? parseTarget(String(item.carbs)) : null
      if (isObject(item) && MEAL_TYPES.includes(item.mealType as MealType) && parsed?.ok) {
        targets.push({ mealType: item.mealType as MealType, carbs: parsed.value })
      } else skipped++
    }
  }
  return {
    ok: true,
    skipped,
    bundle: { format: FORMAT, version: raw.version, kind: raw.kind, exportedAt: time(raw.exportedAt, now), products, savedMeals, targets },
  }
}

/* ------------------------------------------------------------------ */
/* Importing a share file into what is already on the phone            */
/* ------------------------------------------------------------------ */

export interface ImportPlan {
  addProducts: Product[]
  updateProducts: Product[]
  addMeals: SavedMeal[]
  updateMeals: SavedMeal[]
  /** Already here, same or newer: left as they are. */
  unchanged: number
}

const sameProduct = (a: Product, b: Product) =>
  a.name === b.name &&
  a.unit === b.unit &&
  a.state === b.state &&
  a.carbsPer100 === b.carbsPer100 &&
  a.kcalPer100 === b.kcalPer100 &&
  JSON.stringify(a.recipe ?? null) === JSON.stringify(b.recipe ?? null)

/**
 * Decide what a share file would change. Products are matched by id, or by barcode when the
 * other phone scanned the same product separately. A newer version replaces an older one.
 * Products from another phone arrive checked, but not marked "at home" or "favourite":
 * those marks belong to each phone.
 */
export function planImport(
  bundle: Bundle,
  local: { products: Product[]; savedMeals: SavedMeal[] },
): ImportPlan {
  const byId = new Map(local.products.map((p) => [p.id, p]))
  const byBarcode = new Map(local.products.filter((p) => p.barcode).map((p) => [p.barcode!, p]))

  // Incoming id -> the id used on this phone.
  const idMap = new Map<string, string>()
  const match = (incoming: Product) => byId.get(incoming.id) ?? (incoming.barcode ? byBarcode.get(incoming.barcode) : undefined)
  for (const p of bundle.products) idMap.set(p.id, match(p)?.id ?? p.id)
  const remap = (id: string) => idMap.get(id) ?? id

  const plan: ImportPlan = { addProducts: [], updateProducts: [], addMeals: [], updateMeals: [], unchanged: 0 }

  for (const incoming of bundle.products) {
    const existing = match(incoming)
    const ready: Product = {
      ...incoming,
      id: remap(incoming.id),
      ...(incoming.recipe
        ? { recipe: { ...incoming.recipe, ingredients: incoming.recipe.ingredients.map((i) => ({ ...i, productId: remap(i.productId) })) } }
        : {}),
    }
    if (!existing) {
      plan.addProducts.push({ ...ready, atHome: false, favourite: false })
    } else if (incoming.updatedAt > existing.updatedAt && !sameProduct(ready, existing)) {
      plan.updateProducts.push({ ...ready, atHome: existing.atHome, favourite: existing.favourite, createdAt: existing.createdAt })
    } else {
      plan.unchanged++
    }
  }

  const mealsById = new Map(local.savedMeals.map((m) => [m.id, m]))
  for (const incoming of bundle.savedMeals) {
    const ready: SavedMeal = { ...incoming, items: incoming.items.map((i) => ({ ...i, productId: remap(i.productId) })) }
    const existing = mealsById.get(incoming.id)
    if (!existing) plan.addMeals.push(ready)
    else if (incoming.updatedAt > existing.updatedAt) plan.updateMeals.push(ready)
    else plan.unchanged++
  }
  return plan
}

export const importIsEmpty = (p: ImportPlan) =>
  p.addProducts.length + p.updateProducts.length + p.addMeals.length + p.updateMeals.length === 0
