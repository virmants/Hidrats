import { db, newId } from '../db/db'
import type { Product } from '../db/models'
import { fetchOffProduct, type OffOutcome, type OffProduct } from './openFoodFacts'

export type Resolution =
  /** Already in the pantry: no network needed. May still be unconfirmed. */
  | { kind: 'local'; product: Product }
  /** Found online. `product` is an unsaved draft and is NOT confirmed. */
  | { kind: 'remote'; product: Product; off: OffProduct }
  | { kind: 'not-found' }
  | { kind: 'error'; reason: 'network' | 'busy' }

/** A blank product that carries a barcode, for typing the details in by hand. */
export function blankProduct(barcode: string | null): Product {
  const now = Date.now()
  return {
    id: newId(),
    name: '',
    unit: 'g',
    state: 'as-sold',
    carbsPer100: null,
    kcalPer100: null,
    confirmed: false,
    confirmedAt: null,
    favourite: false,
    atHome: false,
    barcode,
    imageUrl: null,
    source: 'manual',
    createdAt: now,
    updatedAt: now,
  }
}

export function draftFromOff(code: string, off: OffProduct): Product {
  const name =
    off.brand && !off.name.toLowerCase().includes(off.brand.toLowerCase())
      ? `${off.name} – ${off.brand}`.replace(/^ – /, '')
      : off.name
  return {
    ...blankProduct(code),
    name,
    unit: off.unit,
    carbsPer100: off.carbsPer100,
    kcalPer100: off.kcalPer100,
    imageUrl: off.imageUrl,
    source: 'openfoodfacts',
    // Never pre-confirmed: an adult must compare the value with the package.
    confirmed: false,
  }
}

/** Pantry first (works offline, uses no request), then Open Food Facts. */
export async function resolveBarcode(
  code: string,
  fetchOff: (code: string) => Promise<OffOutcome> = fetchOffProduct,
): Promise<Resolution> {
  const local = await db.products.where('barcode').equals(code).first()
  if (local) return { kind: 'local', product: local }

  const outcome = await fetchOff(code)
  if (outcome.kind === 'found') {
    return { kind: 'remote', product: draftFromOff(code, outcome.product), off: outcome.product }
  }
  return outcome
}
