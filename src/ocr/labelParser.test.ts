import { describe, expect, it } from 'vitest'
import {
  looksLike,
  normalise,
  planCells,
  readCarbs,
  readKcal,
  CARB_WORDS,
  SUGAR_WORDS,
  type OcrWord,
} from './labelParser'

const w = (text: string, x0: number, y0: number, width = 60, height = 30): OcrWord => ({
  text,
  x0,
  y0,
  x1: x0 + width,
  y1: y0 + height,
})

describe('matching words that OCR garbled', () => {
  it('ignores case, diacritics and punctuation', () => {
    expect(normalise('Ogļhidrāti/')).toBe('oglhidrati')
    expect(normalise('Süsivesikud')).toBe('susivesikud')
  })

  it('finds the carbohydrate word in several languages, even with a wrong letter', () => {
    for (const word of ['Ogļhidrāti/', 'oelhidrāti', 'Carbohydrates', 'Angliavandeniai', 'Glucides', 'Kolhydrat', 'süsivesikud']) {
      expect(looksLike(word, CARB_WORDS), word).toBe(true)
    }
  })

  it('does not take the sugars words, or other rows, for carbohydrate', () => {
    for (const word of ['sugars', 'cukuri', 'sucres', 'Protein', 'Valgud', 'rasvad', 'Fibre']) {
      expect(looksLike(word, CARB_WORDS), word).toBe(false)
    }
    expect(looksLike('cukuri', SUGAR_WORDS)).toBe(true)
    expect(looksLike('sucres', SUGAR_WORDS)).toBe(true)
  })
})

describe('reading the text of a cell', () => {
  it.each([
    ['48 g', 48],
    ['8,2 g', 8.2],
    ['8.2g', 8.2],
    ['11,0', 11],
    ['11,00', 11], // "g" read as 0 after a real ".0": same value
    ['0,5', 0.5],
    ['100', 100],
  ])('carbohydrate %j -> %d', (text, value) => expect(readCarbs(text)).toBe(value))

  it.each([
    ['11,09'], // the "g" was read as a 9: two decimals never occur on a label
    ['8,25'],
    ['101'], // above 100 g per 100 g is impossible
    ['489'],
    ['g'],
    [''],
  ])('carbohydrate %j is not trusted', (text) => expect(readCarbs(text)).toBeNull())

  it('energy needs the kcal unit, so kJ is never taken for it', () => {
    expect(readKcal('532 kcal')).toBe(532)
    expect(readKcal('2217 kJ\n532 keal')).toBe(532)
    expect(readKcal('2217 kJ')).toBeNull()
    expect(readKcal('2217')).toBeNull()
  })
})

/** A table shaped like the chips photo: heading "100 g", a "30 g" portion column, then rows. */
const chipsLike: OcrWord[] = [
  w('100g', 600, 25, 95, 50),
  w('30g', 854, 13, 70, 50),
  w('per', 924, 13, 50, 50),
  w('Carbohydrates', 10, 950, 260), // label of the carbohydrate row
  w('Angliavandeniai', 247, 950, 280),
  w('of', 30, 1100, 40),
  w('sugars', 166, 1100, 120), // label of the sugars row, below
  w('kcal', 692, 466, 70, 55),
]

describe('finding the cells on a table', () => {
  it('picks the carbohydrate row and the per-100 column, and stops before the sugars row', () => {
    const plan = planCells(chipsLike, 1600, 1800)
    expect(typeof plan).toBe('object')
    if (typeof plan === 'string') return
    expect(plan.unit).toBe('g')
    // The carbohydrate window sits in the 100 g column, not the 30 g column...
    expect(plan.carbs.x0).toBeLessThan(620)
    expect(plan.carbs.x1).toBeLessThan(854)
    // ...starts at the carbohydrate label and ends above the sugars label.
    expect(plan.carbs.y0).toBeLessThan(950)
    expect(plan.carbs.y1).toBeLessThan(1100)
    expect(plan.sugars!.y0).toBeGreaterThan(plan.carbs.y0)
    expect(plan.kcal).not.toBeNull()
  })

  it('without a "100 g" heading nothing is picked: the unit and column are unknown', () => {
    expect(planCells(chipsLike.filter((x) => !/^100/.test(x.text)), 1600, 1800)).toBe('no-100-column')
  })

  it('without a carbohydrate label there is no row to read', () => {
    expect(planCells(chipsLike.filter((x) => !/carbo|angli/i.test(x.text)), 1600, 1800)).toBe('no-carb-row')
  })

  it('a heading with a garbled unit gives the column but no unit', () => {
    const garbled = chipsLike.map((x) => (x.text === '100g' ? { ...x, text: '1004' } : x))
    const plan = planCells(garbled, 1600, 1800)
    expect(typeof plan).toBe('object')
    if (typeof plan !== 'string') expect(plan.unit).toBeNull()
  })

  it('reads "100 ml" for liquids', () => {
    const ml = chipsLike.map((x) => (x.text === '100g' ? { ...x, text: '100ml' } : x))
    const plan = planCells(ml, 1600, 1800)
    if (typeof plan !== 'string') expect(plan.unit).toBe('ml')
  })
})
