/**
 * All user-facing text lives in this file (Latvian).
 * Tone: calm and friendly. No "good" or "bad" food wording, no alarm language.
 * This app never mentions insulin, doses or glucose.
 */

import type { ParseFailure } from '../core/parse'

/**
 * Latvian plural forms.
 *  - zero: numbers ending in 0, and 11–19   (0 grami, 10 grami, 11 grami)
 *  - one:  numbers ending in 1, except 11   (1 grams, 21 grams)
 *  - other: everything else                 (2 grami, 5 grami)
 * The words differ per noun, so each call passes its own three forms.
 */
export function plural(n: number, forms: { zero: string; one: string; other: string }): string {
  const int = Math.abs(Math.trunc(n))
  const last = int % 10
  const lastTwo = int % 100
  if (last === 0 || (lastTwo >= 11 && lastTwo <= 19)) return forms.zero
  if (last === 1) return forms.one
  return forms.other
}

/** Number as Latvian people write it: decimal comma, no trailing zeros. */
export function formatNumber(value: number, maxDecimals = 1): string {
  return new Intl.NumberFormat('lv-LV', {
    maximumFractionDigits: maxDecimals,
    useGrouping: false,
  }).format(value)
}

export const lv = {
  appName: 'Hidrats',

  tabs: {
    scan: 'Skenēt',
    pantry: 'Pieliekamais',
    meal: 'Maltīte',
    saved: 'Saglabātās',
    settings: 'Iestatījumi',
  },

  titles: {
    scan: 'Skenēt',
    pantry: 'Pieliekamais',
    meal: 'Maltīte',
    saved: 'Saglabātās maltītes',
    settings: 'Iestatījumi',
  },

  /** Shown on screens that are not built yet (development only). */
  comingSoon: 'Šī sadaļa vēl tiek gatavota.',

  units: {
    gram: { zero: 'gramu', one: 'grams', other: 'grami' },
    millilitre: { zero: 'mililitru', one: 'mililitrs', other: 'mililitri' },
  },

  /** Messages next to an input field. Neutral wording, no alarm colours. */
  fieldErrors: {
    carbsPer100: {
      empty: 'Ievadiet ogļhidrātu daudzumu uz 100 g vai 100 ml.',
      'not-a-number': 'Ievadiet skaitli, piemēram, 12,5.',
      negative: 'Skaitlis nevar būt mazāks par 0.',
      zero: 'Skaitlim jābūt lielākam par 0.',
      'above-max': 'Uz 100 g nevar būt vairāk par 100 g ogļhidrātu.',
    },
    amount: {
      empty: 'Ievadiet daudzumu.',
      'not-a-number': 'Ievadiet skaitli, piemēram, 150.',
      negative: 'Daudzums nevar būt mazāks par 0.',
      zero: 'Daudzumam jābūt lielākam par 0.',
      'above-max': 'Šis daudzums šķiet pārāk liels. Pārbaudiet skaitli.',
    },
    target: {
      empty: 'Ievadiet ogļhidrātu daudzumu maltītei.',
      'not-a-number': 'Ievadiet skaitli, piemēram, 45.',
      negative: 'Skaitlis nevar būt mazāks par 0.',
      zero: 'Skaitlim jābūt lielākam par 0.',
      'above-max': 'Šis skaitlis šķiet pārāk liels. Pārbaudiet to.',
    },
  } satisfies Record<'carbsPer100' | 'amount' | 'target', Record<ParseFailure, string>>,
} as const

export type FieldKind = keyof typeof lv.fieldErrors

export function fieldError(kind: FieldKind, reason: ParseFailure): string {
  return lv.fieldErrors[kind][reason]
}
