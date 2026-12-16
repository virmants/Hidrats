/**
 * Open Food Facts lookup (https://world.openfoodfacts.org).
 *
 * Rules followed (from their API documentation):
 * - Product reads are limited to 15 per minute per user. We stop at 12 and cache every
 *   product on the phone, so a food is looked up only once.
 * - Apps must identify themselves. A browser cannot set `User-Agent`, but the server
 *   allows `X-User-Agent` (checked against its CORS answer), so we send that.
 * - Only the fields we need are requested.
 * - Data is ODbL, images are CC BY-SA: the credit is shown in the app.
 */

import { MAX_CARBS_PER_100, MAX_KCAL_PER_100 } from '../core/parse'
import type { Unit } from '../db/models'

const ENDPOINT = 'https://world.openfoodfacts.org/api/v2/product/'
const FIELDS = [
  'code',
  'product_name',
  'brands',
  'quantity',
  'nutriments',
  'image_front_small_url',
  'countries_tags',
].join(',')

/** Generic on purpose: no names, e-mail addresses or personal links. */
const APP_ID = 'Hidrats/0.1 (family web app)'

/** What Open Food Facts told us. Nothing here is trusted until an adult confirms it. */
export interface OffProduct {
  name: string
  brand: string | null
  unit: Unit
  /** From the `carbohydrates_100g` field. null when missing or not a sensible number. */
  carbsPer100: number | null
  kcalPer100: number | null
  imageUrl: string | null
  countryTags: string[]
  /** True when we cannot tell that the label follows the EU rule (carbohydrate without fibre). */
  needsLabelCheck: boolean
}

/** Countries whose labels follow the EU rule: carbohydrate does not include fibre. */
const EU_RULE_COUNTRIES = new Set([
  'en:austria', 'en:belgium', 'en:bulgaria', 'en:croatia', 'en:cyprus', 'en:czech-republic',
  'en:denmark', 'en:estonia', 'en:finland', 'en:france', 'en:germany', 'en:greece',
  'en:hungary', 'en:ireland', 'en:italy', 'en:latvia', 'en:lithuania', 'en:luxembourg',
  'en:malta', 'en:netherlands', 'en:poland', 'en:portugal', 'en:romania', 'en:slovakia',
  'en:slovenia', 'en:spain', 'en:sweden',
  // Not in the EU, but use the same labelling rule.
  'en:iceland', 'en:liechtenstein', 'en:norway', 'en:switzerland', 'en:united-kingdom',
])

export function needsLabelCheck(countryTags: string[]): boolean {
  return !countryTags.some((tag) => EU_RULE_COUNTRIES.has(tag))
}

function numberOrNull(value: unknown, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : null
}

/** Pure: turns an API answer into an OffProduct, or null when the product does not exist. */
export function parseOffResponse(json: unknown): OffProduct | null {
  if (typeof json !== 'object' || json === null) return null
  const root = json as { status?: unknown; product?: unknown }
  if (root.status !== 1 || typeof root.product !== 'object' || root.product === null) return null

  const p = root.product as Record<string, unknown>
  const nutriments = (typeof p.nutriments === 'object' && p.nutriments !== null ? p.nutriments : {}) as Record<
    string,
    unknown
  >

  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
  const brand = text(p.brands).split(',')[0].trim()
  const image = text(p.image_front_small_url)
  const countryTags = Array.isArray(p.countries_tags)
    ? p.countries_tags.filter((t): t is string => typeof t === 'string')
    : []

  return {
    name: text(p.product_name).slice(0, 120),
    brand: brand || null,
    // Liquids are labelled per 100 ml. The quantity ("1 l", "330 ml") is the only hint we get.
    unit: /\d\s*(ml|cl|dl|l)\b/i.test(text(p.quantity)) ? 'ml' : 'g',
    carbsPer100: numberOrNull(nutriments.carbohydrates_100g, MAX_CARBS_PER_100),
    kcalPer100: numberOrNull(nutriments['energy-kcal_100g'], MAX_KCAL_PER_100),
    imageUrl: /^https:\/\/images\.openfoodfacts\.(org|net)\//.test(image) ? image : null,
    countryTags,
    needsLabelCheck: needsLabelCheck(countryTags),
  }
}

export type OffOutcome =
  | { kind: 'found'; product: OffProduct }
  | { kind: 'not-found' }
  | { kind: 'error'; reason: 'network' | 'busy' }

/* ---------- Self-imposed rate limit (their limit is 15 per minute) ---------- */

const MAX_PER_MINUTE = 12
const recent: number[] = []

function tooManyRequests(now: number): boolean {
  while (recent.length > 0 && now - recent[0] > 60_000) recent.shift()
  return recent.length >= MAX_PER_MINUTE
}

/** Test helper. */
export function resetRateLimit(): void {
  recent.length = 0
}

export async function fetchOffProduct(
  code: string,
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<OffOutcome> {
  if (tooManyRequests(now())) return { kind: 'error', reason: 'busy' }
  recent.push(now())

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10_000)
  try {
    const url = `${ENDPOINT}${encodeURIComponent(code)}.json?fields=${FIELDS}`
    const response = await fetchImpl(url, {
      headers: { 'X-User-Agent': APP_ID },
      signal: controller.signal,
    })
    if (response.status === 404) return { kind: 'not-found' }
    if (response.status === 429 || response.status === 503) return { kind: 'error', reason: 'busy' }
    if (!response.ok) return { kind: 'error', reason: 'network' }

    const product = parseOffResponse(await response.json())
    return product ? { kind: 'found', product } : { kind: 'not-found' }
  } catch {
    return { kind: 'error', reason: 'network' }
  } finally {
    clearTimeout(timer)
  }
}
