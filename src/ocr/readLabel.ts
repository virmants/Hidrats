import type { OcrEngine } from './engine'
import { planCells, readCarbs, readKcal, type Box, type Unit } from './labelParser'
import { inkClusters, splitTrailingUnit, type Cluster, type Prepared } from './prepare'

export type ReadingProblem =
  | 'no-carb-row' //        could not find the carbohydrate line
  | 'no-100-column' //      could not find the "per 100 g / 100 ml" column, so it is not safe to pick a number
  | 'carbs-unclear' //      found the cell but could not read a number in it with confidence
  | 'carbs-inconsistent' // the sugars number came out larger than carbohydrate: something was misread

export interface LabelReading {
  /** null when the unit could not be read. The screen then asks. */
  unit: Unit | null
  /** Carbohydrate per 100 g / 100 ml. null when not read with confidence: never 0. */
  carbsPer100: number | null
  /**
   * Set instead of `carbsPer100` when the number was read without a visible decimal comma
   * but could have one ("82" might be "8,2"). The adult picks the right one against the photo.
   */
  carbsChoices: number[] | null
  kcalPer100: number | null
  problem: ReadingProblem | null
}

const NUMBER_CHARS = '0123456789,. gml'
const DIGITS_ONLY = '0123456789,.'
const ENERGY_CHARS = '0123456789.,kcalJ '
const EMPTY: LabelReading = { unit: null, carbsPer100: null, carbsChoices: null, kcalPer100: null, problem: null }

/** A cluster must be about as tall as a line of text, or it is a speck or a leftover piece of a ruled line. */
const isTextSized = (c: Cluster, lineHeight: number) =>
  c.y1 - c.y0 >= lineHeight * 0.5 && c.x1 - c.x0 >= lineHeight * 0.4

const pad = (c: Cluster, by: number): Box => ({ x0: c.x0 - by, y0: c.y0 - by, x1: c.x1 + by, y1: c.y1 + by })

/**
 * Read one number from a cell in two different ways. The number is accepted only if the ways do
 * not disagree. Digits are easy to confuse ("g" looks like "9"), and a wrong number is worse
 * than an empty field.
 */
interface Read {
  value: number
  /** True if a decimal comma or point was seen in the text. */
  separator: boolean
  /** True if the value was only recovered by dropping a last digit that was probably the unit "g". */
  salvaged?: boolean
}

/**
 * "11,09" is read for "11,0 g": the letter g became a 9. Two decimals never occur, so the last
 * digit is dropped, but the result is only ever offered as a choice, never filled in silently.
 */
function salvageUnitDigit(text: string, read: (text: string) => number | null): Read | null {
  const match = /^\s*(\d{1,3}[.,]\d)\d\s*$/.exec(text)
  const value = match ? read(match[1]) : null
  return value === null ? null : { value, separator: true, salvaged: true }
}

async function readNumber(
  engine: OcrEngine,
  gray: Prepared['gray'],
  box: Box,
  read: (text: string) => number | null,
  chars: string,
): Promise<Read | null> {
  const texts = [await engine.cell(gray, box, { chars }), await engine.cell(gray, box, {})]
  const values = texts.map(read)
  const separator = texts.every((t) => /\d[.,]\d/.test(t))
  const [restricted, free] = values
  if (restricted !== null && free !== null) return restricted === free ? { value: restricted, separator } : null
  const only = restricted ?? free
  if (only === null) return salvageUnitDigit(texts[0], read)
  return { value: only, separator }
}

/**
 * Read carbohydrate (and energy) per 100 g / 100 ml from a prepared picture of a table.
 * Leaves a field empty whenever it is not sure.
 */
export async function readLabel(prepared: Prepared, engine: OcrEngine): Promise<LabelReading> {
  const { binary, gray } = prepared
  // Look for the table on the black-and-white picture first, then on the greyscale one:
  // each is better at different packs.
  let plan = planCells(await engine.words(binary), binary.width, binary.height)
  if (typeof plan === 'string') plan = planCells(await engine.words(gray), gray.width, gray.height)
  if (typeof plan === 'string') return { ...EMPTY, problem: plan }

  const gap = Math.max(10, plan.lineHeight * 0.5)
  const topmost = (box: Box) =>
    inkClusters(binary, box, gap, 25, plan.lineHeight)
      .filter((c) => isTextSized(c, plan.lineHeight))
      .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)[0]

  /** Read a carbohydrate-type cell: without its "g", so the letter cannot be mistaken for a digit. */
  const readCell = (cluster: Cluster) => {
    const { main, hadUnit } = splitTrailingUnit(binary, cluster, plan.lineHeight)
    return hadUnit
      ? readNumber(engine, gray, pad(main, 8), readCarbs, DIGITS_ONLY)
      : readNumber(engine, gray, pad(cluster, 8), readCarbs, NUMBER_CHARS)
  }

  // Energy is optional and never blocks the carbohydrate value.
  let kcalPer100: number | null = null
  if (plan.kcal) {
    const line = plan.kcal
    const wide = { ...line, y0: line.y0 - plan.lineHeight * 0.5, y1: line.y1 + plan.lineHeight * 0.5 }
    const middle = (line.y0 + line.y1) / 2
    const onLine = inkClusters(binary, wide, gap, 25, plan.lineHeight).filter(
      (c) => isTextSized(c, plan.lineHeight) && c.y0 <= middle && c.y1 >= middle,
    )
    const cluster = onLine.sort((a, b) => a.x0 - b.x0)[0]
    if (cluster) kcalPer100 = (await readNumber(engine, gray, pad(cluster, 8), readKcal, ENERGY_CHARS))?.value ?? null
  }

  const unclear: LabelReading = { ...EMPTY, unit: plan.unit, kcalPer100, problem: 'carbs-unclear' }
  const carbsCluster = topmost(plan.carbs)
  if (!carbsCluster) return unclear
  const carbsRead = await readCell(carbsCluster)
  if (carbsRead === null) return unclear
  const carbs = carbsRead.value
  const salvaged = carbsRead.salvaged === true

  // Cross-check: "of which sugars" can never be more than total carbohydrate. If it is, one of the
  // two was misread, so the number is not filled in. It is only offered, for the adult to check.
  let inconsistent = false
  const sugarsCluster = plan.sugars ? topmost(plan.sugars) : undefined
  if (sugarsCluster) {
    const sugars = (await readCell(sugarsCluster))?.value ?? null
    inconsistent = sugars !== null && sugars > carbs + 0.05
  }

  // A whole number of 10 or more, read without a visible comma, may have lost its comma
  // ("82" for "8,2"). Do not guess: offer both and let the adult choose.
  const maybeLostComma = !carbsRead.separator && Number.isInteger(carbs) && carbs >= 10 && carbs < 100
  if (maybeLostComma) {
    return { ...EMPTY, unit: plan.unit, carbsChoices: [carbs, carbs / 10], kcalPer100, problem: null }
  }
  if (salvaged || inconsistent) {
    return { ...EMPTY, unit: plan.unit, carbsChoices: [carbs], kcalPer100, problem: null }
  }

  return { ...EMPTY, unit: plan.unit, carbsPer100: carbs, kcalPer100 }
}
