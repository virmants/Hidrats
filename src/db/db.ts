import Dexie, { type Table } from 'dexie'
import type { Bundle, ImportPlan } from '../core/exchange'
import type { MealTarget, MealType, Product, SavedMeal } from './models'

/** Everything lives in this browser on this phone. Nothing is sent anywhere. */
class HidratsDB extends Dexie {
  products!: Table<Product, string>
  targets!: Table<MealTarget, MealType>
  savedMeals!: Table<SavedMeal, string>

  constructor(name = 'hidrats') {
    super(name)
    this.version(1).stores({
      products: 'id, name, barcode',
      targets: 'mealType',
    })
    this.version(2).stores({
      products: 'id, name, barcode',
      targets: 'mealType',
      savedMeals: 'id, name',
    })
  }
}

export const db = new HidratsDB()

export function newId(): string {
  return crypto.randomUUID()
}

/**
 * A homemade dish was calculated from its ingredients. When an ingredient's carbs change, or the
 * ingredient is deleted, the dish's number may be wrong, so it goes back to "needs checking".
 */
async function uncheckDishesUsing(productId: string, carbsNow: number | null | 'deleted'): Promise<void> {
  const dishes = await db.products.filter((p) => !!p.recipe).toArray()
  for (const dish of dishes) {
    const used = dish.recipe!.ingredients.find((i) => i.productId === productId)
    if (!used) continue
    if (carbsNow === 'deleted' || carbsNow !== used.carbsPer100) {
      await db.products.update(dish.id, { confirmed: false, confirmedAt: null, updatedAt: Date.now() })
    }
  }
}

/** `keepTime`: an imported product keeps the time it was last changed on the other phone. */
export async function saveProduct(product: Product, keepTime = false): Promise<void> {
  await db.transaction('rw', db.products, async () => {
    await db.products.put({ ...product, updatedAt: keepTime ? product.updatedAt : Date.now() })
    if (!product.recipe) await uncheckDishesUsing(product.id, product.carbsPer100)
  })
}

export async function deleteProduct(id: string): Promise<void> {
  await db.transaction('rw', db.products, async () => {
    await db.products.delete(id)
    await uncheckDishesUsing(id, 'deleted')
  })
}

export async function saveMeal(meal: SavedMeal): Promise<void> {
  await db.savedMeals.put({ ...meal, updatedAt: Date.now() })
}

export async function deleteMeal(id: string): Promise<void> {
  await db.savedMeals.delete(id)
}

export async function toggleFavourite(id: string): Promise<void> {
  await db.products.where('id').equals(id).modify((p) => {
    p.favourite = !p.favourite
    p.updatedAt = Date.now()
  })
}

export async function toggleAtHome(id: string): Promise<void> {
  await db.products.where('id').equals(id).modify((p) => {
    p.atHome = !p.atHome
    p.updatedAt = Date.now()
  })
}

export async function setTarget(mealType: MealType, carbs: number): Promise<void> {
  await db.targets.put({ mealType, carbs })
}

export async function removeTarget(mealType: MealType): Promise<void> {
  await db.targets.delete(mealType)
}

/** Add and update what a share file brings. Nothing is deleted. */
export async function applyImport(plan: ImportPlan): Promise<void> {
  await db.transaction('rw', db.products, db.savedMeals, async () => {
    for (const product of [...plan.addProducts, ...plan.updateProducts]) await saveProduct(product, true)
    await db.savedMeals.bulkPut([...plan.addMeals, ...plan.updateMeals])
  })
}

export async function readEverything(): Promise<{ products: Product[]; savedMeals: SavedMeal[]; targets: MealTarget[] }> {
  const [products, savedMeals, targets] = await Promise.all([
    db.products.toArray(),
    db.savedMeals.toArray(),
    db.targets.toArray(),
  ])
  return { products, savedMeals, targets }
}

/** Replace everything on this phone with the contents of a backup. */
export async function restoreBackup(bundle: Bundle): Promise<void> {
  await db.transaction('rw', db.products, db.savedMeals, db.targets, async () => {
    await Promise.all([db.products.clear(), db.savedMeals.clear(), db.targets.clear()])
    await db.products.bulkPut(bundle.products)
    await db.savedMeals.bulkPut(bundle.savedMeals)
    await db.targets.bulkPut(bundle.targets)
  })
}
