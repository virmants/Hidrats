import Dexie, { type Table } from 'dexie'
import type { MealTarget, MealType, Product } from './models'

/** Everything lives in this browser on this phone. Nothing is sent anywhere. */
class HidratsDB extends Dexie {
  products!: Table<Product, string>
  targets!: Table<MealTarget, MealType>

  constructor(name = 'hidrats') {
    super(name)
    this.version(1).stores({
      products: 'id, name, barcode',
      targets: 'mealType',
    })
  }
}

export const db = new HidratsDB()

export function newId(): string {
  return crypto.randomUUID()
}

export async function saveProduct(product: Product): Promise<void> {
  await db.products.put({ ...product, updatedAt: Date.now() })
}

export async function deleteProduct(id: string): Promise<void> {
  await db.products.delete(id)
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
