import { describe, expect, it } from 'vitest'
import { buildBackup, buildShare, importIsEmpty, parseBundle, planImport } from './exchange'
import type { Product, SavedMeal } from '../db/models'

const product = (id: string, extra: Partial<Product> = {}): Product => ({
  id,
  name: id,
  unit: 'g',
  state: 'as-sold',
  carbsPer100: 20,
  kcalPer100: null,
  confirmed: true,
  confirmedAt: 1,
  favourite: true,
  atHome: true,
  barcode: null,
  imageUrl: null,
  source: 'manual',
  createdAt: 1,
  updatedAt: 10,
  ...extra,
})

const meal = (id: string, productIds: string[]): SavedMeal => ({
  id,
  name: id,
  mealType: 'lunch',
  items: productIds.map((productId, i) => ({ productId, name: productId, amountText: i === 0 ? '' : '50', isFiller: i === 0 })),
  createdAt: 1,
  updatedAt: 10,
})

const roundTrip = (b: unknown) => parseBundle(JSON.stringify(b))

describe('building a share file', () => {
  it('brings the products a meal needs and the ingredients of a dish, without personal marks', () => {
    const dish = product('plovs', { recipe: { cookedWeight: 400, ingredients: [{ productId: 'rice', name: 'rice', amount: 200, carbsPer100: 78 }] } })
    const all = [product('rice'), product('bread'), product('unused'), dish]
    const bundle = buildShare(all, [meal('m1', ['bread', 'plovs'])], new Set(), new Set(['m1']))
    expect(bundle.products.map((p) => p.id).sort()).toEqual(['bread', 'plovs', 'rice'])
    expect(bundle.products.every((p) => !p.atHome && !p.favourite)).toBe(true)
    expect(bundle.targets).toEqual([])
  })

  it('never shares a product that is not checked', () => {
    const bundle = buildShare([product('a', { confirmed: false })], [], new Set(['a']), new Set())
    expect(bundle.products).toEqual([])
  })
})

describe('reading a file', () => {
  it('reads back what was written, including the targets of a backup', () => {
    const backup = buildBackup([product('a')], [meal('m', ['a'])], [{ mealType: 'lunch', carbs: 60 }], 5)
    const parsed = roundTrip(backup)
    expect(parsed).toMatchObject({ ok: true, skipped: 0 })
    if (parsed.ok) {
      expect(parsed.bundle.products[0].name).toBe('a')
      expect(parsed.bundle.targets).toEqual([{ mealType: 'lunch', carbs: 60 }])
    }
  })

  it('refuses files that are not from this app, or from a newer version', () => {
    expect(parseBundle('hello')).toEqual({ ok: false, problem: 'not-json' })
    expect(roundTrip({ foo: 1 })).toEqual({ ok: false, problem: 'not-hidrats' })
    expect(roundTrip({ format: 'hidrats', kind: 'share', version: 99 })).toEqual({ ok: false, problem: 'too-new' })
    expect(parseBundle('x'.repeat(9_000_000))).toEqual({ ok: false, problem: 'too-big' })
  })

  it('drops damaged items instead of storing them, and never trusts a checked flag without a value', () => {
    const file = {
      format: 'hidrats',
      kind: 'share',
      version: 1,
      products: [
        product('ok'),
        product('absurd', { carbsPer100: 500 }),
        { ...product('nameless'), name: '' },
        { ...product('unit'), unit: 'kg' },
        { ...product('nocarbs'), carbsPer100: null }, // marked checked but has no value
        { ...product('picture'), imageUrl: 'javascript:alert(1)' },
        'rubbish',
      ],
      savedMeals: [{ id: 'm', name: 'm', mealType: 'brunch', items: [] }],
    }
    const parsed = roundTrip(file)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.bundle.products.map((p) => p.id)).toEqual(['ok', 'nocarbs', 'picture'])
    expect(parsed.bundle.products[1].confirmed).toBe(false)
    expect(parsed.bundle.products[2].imageUrl).toBeNull()
    expect(parsed.skipped).toBe(5)
  })

  it('ignores targets in a share file', () => {
    const parsed = roundTrip({ format: 'hidrats', kind: 'share', version: 1, products: [], savedMeals: [], targets: [{ mealType: 'lunch', carbs: 60 }] })
    expect(parsed.ok && parsed.bundle.targets).toEqual([])
  })
})

describe('importing a share file', () => {
  const incoming = (products: Product[], meals: SavedMeal[] = []) => ({
    format: 'hidrats' as const, version: 1, kind: 'share' as const, exportedAt: 1, products, savedMeals: meals, targets: [],
  })

  it('adds new products as checked, not at home and not favourite', () => {
    const plan = planImport(incoming([product('new')]), { products: [], savedMeals: [] })
    expect(plan.addProducts).toHaveLength(1)
    expect(plan.addProducts[0]).toMatchObject({ confirmed: true, atHome: false, favourite: false })
  })

  it('leaves a product alone when this phone already has the same or a newer one', () => {
    const local = [product('a', { updatedAt: 20, carbsPer100: 30 })]
    const plan = planImport(incoming([product('a', { updatedAt: 10 })]), { products: local, savedMeals: [] })
    expect(importIsEmpty(plan)).toBe(true)
    expect(plan.unchanged).toBe(1)
  })

  it('updates to a newer version but keeps this phone\'s own at-home and favourite marks', () => {
    const local = [product('a', { updatedAt: 5, atHome: true, favourite: false })]
    const plan = planImport(incoming([product('a', { updatedAt: 10, carbsPer100: 25, atHome: false, favourite: true })]), { products: local, savedMeals: [] })
    expect(plan.updateProducts[0]).toMatchObject({ carbsPer100: 25, atHome: true, favourite: false })
  })

  it('recognises the same barcode under another id and points meals at the local product', () => {
    const local = [product('mine', { barcode: '4750000000001', updatedAt: 99 })]
    const theirs = product('theirs', { barcode: '4750000000001' })
    const plan = planImport(incoming([theirs], [meal('m', ['theirs'])]), { products: local, savedMeals: [] })
    expect(plan.addProducts).toEqual([])
    expect(plan.addMeals[0].items[0].productId).toBe('mine')
  })

  it('remaps a dish\'s ingredients too', () => {
    const local = [product('mine', { barcode: '4750000000001', updatedAt: 99 })]
    const dish = product('dish', { recipe: { cookedWeight: 100, ingredients: [{ productId: 'theirs', name: 'x', amount: 50, carbsPer100: 20 }] } })
    const plan = planImport(incoming([product('theirs', { barcode: '4750000000001' }), dish]), { products: local, savedMeals: [] })
    expect(plan.addProducts[0].recipe?.ingredients[0].productId).toBe('mine')
  })
})
