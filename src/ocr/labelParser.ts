/**
 * Finding the carbohydrate and energy numbers on a nutrition table, from OCR words.
 *
 * Plain page-reading OCR garbles small bold digits on curved or glossy packs. So reading is
 * done in two passes:
 *   1. read the whole table loosely, only to find WHERE things are;
 *   2. cut out the one cell we need and read just that, enlarged, digits only.
 * This file is the "where" part (pure, testable) plus the "what does the cell say" part.
 *
 * Safety rules, from the brief:
 * - Only the carbohydrate row is used. The "of which sugars" row is never taken as carbohydrate.
 * - Only the "per 100 g" / "per 100 ml" column is used, never "per portion" or "% reference intake".
 *   If that column cannot be found, nothing is filled in.
 * - If anything is unclear, the field stays empty. A wrong guess is worse than an empty field.
 */

import { MAX_CARBS_PER_100, MAX_KCAL_PER_100, parseDecimal } from '../core/parse'

export interface OcrWord {
  text: string
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

/* ---------- Text matching that survives OCR mistakes ---------- */

/** Lower case, no diacritics, only letters and digits. "Ogļhidrāti/" -> "oglhidrati". */
export function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]/g, '')
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const above = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1))
      diagonal = above
    }
  }
  return row[b.length]
}

/** True when `word` is one of `keywords`, allowing about one wrong letter per four. */
export function looksLike(word: string, keywords: readonly string[]): boolean {
  const w = normalise(word)
  if (w.length < 4) return false
  return keywords.some((k) => {
    const allowed = Math.floor(k.length / 4)
    return Math.abs(w.length - k.length) <= allowed && distance(w, k) <= allowed
  })
}

// Latvian, English, French first (the languages of the brief), then the other languages that
// share Baltic and Nordic labels. All are already folded: no diacritics, lower case.
export const CARB_WORDS = [
  'oglhidrati', 'carbohydrates', 'carbohydrate', 'glucides', 'glucide',
  'angliavandeniai', 'susivesikud', 'kolhydrat', 'hiilihydraatit', 'kohlenhydrate',
]
export const SUGAR_WORDS = [
  'sugars', 'sugar', 'sucres', 'cukuri', 'cukuru', 'cukurs', 'cukrus', 'cukru',
  'suhkrud', 'sockerarter', 'sokereita', 'zucker',
]

/* ---------- Locating the cells ---------- */

export type Unit = 'g' | 'ml'

export interface CellPlan {
  /** null when the heading was found but its unit could not be read. */
  unit: Unit | null
  /** Typical text height in pixels, from the label words. Used to ignore specks and join letters. */
  lineHeight: number
  /** Where the carbohydrate number should be. */
  carbs: Box
  /** Where the "of which sugars" number should be, if the sugars row was found. Used as a cross-check. */
  sugars: Box | null
  /** The energy line in the same column, if a kcal word was found. y0..y1 is the kcal word's own line. */
  kcal: Box | null
}

export type PlanProblem = 'no-100-column' | 'no-carb-row'

const height = (w: OcrWord) => w.y1 - w.y0
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/**
 * Words that look like the "100 g" or "100 ml" column heading. On curved or glossy packs the
 * unit is often garbled ("1004" for "100 g"). Such a heading still tells us WHERE the column
 * is, but not the unit, so the unit is then reported as unknown (null) instead of guessed.
 */
function headerCandidates(words: OcrWord[]) {
  const found: { word: OcrWord; unit: Unit | null }[] = []
  words.forEach((word, i) => {
    const n = normalise(word.text)
    let m = /^100(g|ml|m[li1]?)?$/.exec(n)
    if (m) {
      let unit: Unit | null = m[1] === 'g' ? 'g' : m[1] ? 'ml' : null
      if (!unit) {
        // "100" then "g" / "ml" as the next word, on the same line
        const next = words[i + 1]
        const nn = next ? normalise(next.text) : ''
        if (next && Math.abs(next.y0 - word.y0) < height(word)) unit = nn.startsWith('ml') ? 'ml' : nn === 'g' ? 'g' : null
      }
      found.push({ word, unit })
      return
    }
    m = /(?:per|uz|pro)100(g|ml)/.exec(n) // "per100g" glued together
    if (m) {
      found.push({ word, unit: m[1] as Unit })
      return
    }
    if (/^100[0-9a-z]$/.test(n)) found.push({ word, unit: null }) // "1004", "100q": heading with a garbled unit
  })
  return found
}

export function planCells(words: OcrWord[], imageWidth: number, imageHeight: number): CellPlan | PlanProblem {
  // 1. Carbohydrate and sugar labels.
  const carbWords = words.filter((w) => looksLike(w.text, CARB_WORDS))
  if (carbWords.length === 0) return 'no-carb-row'
  const lineH = Math.max(12, median(carbWords.map(height)))

  // The label can be printed in several languages: keep the top-most group that sits on one row.
  const carbTop = Math.min(...carbWords.map((w) => w.y0))
  const carbRow = carbWords.filter((w) => w.y0 < carbTop + lineH * 3)
  const carbBottom = Math.max(...carbRow.map((w) => w.y1))

  const sugarWords = words.filter((w) => looksLike(w.text, SUGAR_WORDS) && w.y0 > carbTop + lineH * 0.8)
  const sugarTop = sugarWords.length > 0 ? Math.min(...sugarWords.map((w) => w.y0)) : null

  // 2. The "100 g / 100 ml" column heading: the top-most candidate above the carbohydrate row.
  const headers = headerCandidates(words)
    .filter((h) => h.word.y1 < carbTop)
    .sort((a, b) => a.word.y0 - b.word.y0)
  const header = headers[0]
  if (!header) return 'no-100-column'
  const unit: Unit | null = header.unit

  // Column edges: from just left of the heading to the next heading on its right.
  const band = (w: OcrWord) => Math.abs(w.y0 - header.word.y0) < lineH * 3.5
  const rightNeighbours = words.filter((w) => band(w) && w.x0 > header.word.x1 + 8).map((w) => w.x0)
  const nextHeading = rightNeighbours.length > 0 ? Math.min(...rightNeighbours) : null
  const colX0 = Math.max(0, header.word.x0 - imageWidth * 0.05)
  const colX1 = Math.min(
    imageWidth,
    nextHeading !== null ? (header.word.x1 + nextHeading) / 2 + (nextHeading - header.word.x1) * 0.1 : header.word.x1 + imageWidth * 0.1,
  )

  // 3. Cells.
  const carbsBox: Box = {
    x0: colX0,
    x1: colX1,
    y0: Math.max(0, carbTop - lineH * 0.6),
    y1: Math.min(imageHeight, sugarTop !== null ? sugarTop - lineH * 0.15 : carbBottom + lineH * 1.5),
  }
  const sugarsBox: Box | null =
    sugarTop === null
      ? null
      : { x0: colX0, x1: colX1, y0: Math.max(0, sugarTop - lineH * 0.4), y1: Math.min(imageHeight, sugarTop + lineH * 3) }

  // 4. Energy: a "kcal" word inside the column, above the carbohydrate row.
  const kcalWords = words
    .filter((w) => looksLike(w.text, ['kcal']))
    .filter((w) => w.y1 < carbTop && w.x1 > colX0 && w.x0 < colX1 + lineH * 3)
  const kcal = kcalWords.sort((a, b) => a.y0 - b.y0)[0]
  const kcalBox: Box | null = kcal
    ? { x0: colX0, x1: colX1, y0: kcal.y0, y1: kcal.y1 }
    : null

  return { unit, lineHeight: lineH, carbs: carbsBox, sugars: sugarsBox, kcal: kcalBox }
}

/* ---------- Reading what the cell says ---------- */

export interface Reading {
  value: number
  /** True if a unit followed the number (g, ml, kcal). */
  hadUnit: boolean
}

/** First number in the text, e.g. "48 g" -> 48, "8,2g" -> 8.2, "532 kcal" -> 532. */
export function firstNumber(text: string, max: number): Reading | null {
  const match = /(\d{1,4}(?:[.,]\d{1,2})?)\s*(g|ml|kcal|keal|kcai)?/i.exec(text.replace(/\s+/g, ' '))
  if (!match) return null
  const parsed = parseDecimal(match[1])
  if (!parsed.ok || parsed.value > max) return null
  return { value: parsed.value, hadUnit: Boolean(match[2]) }
}

/**
 * Carbohydrate from the text of a cell. Labels print at most one decimal for carbohydrate
 * ("11,0", "8,2"), so a number with two decimals ("11,09") means a letter next to it was read
 * as a digit. That is rejected rather than trusted.
 */
export function readCarbs(text: string): number | null {
  const match = /(\d{1,4})(?:[.,](\d+))?/.exec(text)
  if (!match) return null
  if (match[2] !== undefined && match[2].length > 1) {
    // "11,00" is the same as "11,0"; anything else with two decimals is a misread.
    if (!/^0+$/.test(match[2])) return null
  }
  return firstNumber(text, MAX_CARBS_PER_100)?.value ?? null
}

/** Energy in kcal. Only a number that is followed by "kcal" counts, so kJ is never mistaken for it. */
export function readKcal(text: string): number | null {
  const match = /(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:kcal|keal|kcai|kca|kcl)/i.exec(text.replace(/\s+/g, ' '))
  if (!match) return null
  const parsed = parseDecimal(match[1])
  return parsed.ok && parsed.value <= MAX_KCAL_PER_100 ? parsed.value : null
}
