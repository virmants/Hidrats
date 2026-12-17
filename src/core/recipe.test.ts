import { describe, expect, it } from 'vitest'
import { dishCarbs, recipeIsStale } from './recipe'
import { availability, draftFromSaved, toSavedItems } from './savedMeal'

const food = (carbsPer100: number | null, confirmed = true) => ({ carbsPer100, confirmed })

describe('carbs of a homemade dish', () => {
  it('adds up the ingredients and divides by the cooked weight', () => {
    // 200 g rice at 78 g/100 g = 156 g carbs; 100 g carrots at 7 = 7 g; cooked weight 500 g
    const result = dishCarbs(
      [
        { amount: 200, food: food(78) },
        { amount: 100, food: food(7) },
      ],
      500,
    )
    expect(result).toEqual({ ok: true, carbsPer100: 32.6, totalCarbs: 163 })
  })

  it('refuses an ingredient that is not checked, or missing, instead of treating it as 0', () => {
    expect(dishCarbs([{ amount: 100, food: food(10, false) }], 100)).toMatchObject({ ok: false, problem: 'unusable-ingredient' })
    expect(dishCarbs([{ amount: 100, food: food(null) }], 100)).toMatchObject({ ok: false, problem: 'unusable-ingredient' })
    expect(dishCarbs([{ amount: 100, food: undefined }], 100)).toMatchObject({ ok: false, problem: 'unusable-ingredient' })
  })

  it('needs ingredients, a positive amount and a cooked weight', () => {
    expect(dishCarbs([], 100)).toMatchObject({ problem: 'no-ingredients' })
    expect(dishCarbs([{ amount: 0, food: food(10) }], 100)).toMatchObject({ problem: 'bad-amount' })
    expect(dishCarbs([{ amount: 50, food: food(10) }], 0)).toMatchObject({ problem: 'bad-cooked-weight' })
  })

  it('rejects more than 100 g of carbs per 100 g, which means the cooked weight is wrong', () => {
    expect(dishCarbs([{ amount: 100, food: food(80) }], 50)).toMatchObject({ problem: 'above-100' })
  })

  it('notices when an ingredient changed or was deleted', () => {
    const recipe = { cookedWeight: 100, ingredients: [{ productId: 'a', name: 'A', amount: 50, carbsPer100: 10 }] }
    expect(recipeIsStale(recipe, new Map([['a', { carbsPer100: 10 }]]))).toBe(false)
    expect(recipeIsStale(recipe, new Map([['a', { carbsPer100: 12 }]]))).toBe(true)
    expect(recipeIsStale(recipe, new Map())).toBe(true)
  })
})

describe('saved meals', () => {
  const draft = {
    items: [
      { key: 'k1', productId: 'rice', amountText: ' 150 ' },
      { key: 'k2', productId: 'bread', amountText: '77' },
    ],
    fillerKey: 'k2',
  }

  it('keeps the foods and which one fills the rest, and drops the amount of that one', () => {
    const items = toSavedItems(draft, (id) => id.toUpperCase())
    expect(items).toEqual([
      { productId: 'rice', name: 'RICE', amountText: '150', isFiller: false },
      { productId: 'bread', name: 'BREAD', amountText: '', isFiller: true },
    ])
    let n = 0
    const back = draftFromSaved(items, () => `n${++n}`)
    expect(back.items.map((i) => i.productId)).toEqual(['rice', 'bread'])
    expect(back.fillerKey).toBe('n2')
  })

  it('is available when all foods are checked, and "at home" only when all are at home', () => {
    const items = toSavedItems(draft, (id) => id)
    const home = new Map([
      ['rice', { ...food(78), atHome: true }],
      ['bread', { ...food(45), atHome: true }],
    ])
    expect(availability(items, home)).toEqual({ problems: [], allAtHome: true })

    const notAll = new Map(home).set('bread', { ...food(45), atHome: false })
    expect(availability(items, notAll)).toEqual({ problems: [], allAtHome: false })

    const unchecked = new Map(home).set('bread', { ...food(45, false), atHome: true })
    expect(availability(items, unchecked)).toEqual({ problems: ['bread'], allAtHome: false })

    const deleted = new Map(home)
    deleted.delete('rice')
    expect(availability(items, deleted).problems).toEqual(['rice'])
  })
})
