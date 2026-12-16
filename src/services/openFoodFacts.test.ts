import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fetchOffProduct,
  needsLabelCheck,
  parseOffResponse,
  resetRateLimit,
} from './openFoodFacts'

const nutella = {
  code: '3017620422003',
  status: 1,
  product: {
    product_name: 'Nutella',
    brands: 'Ferrero, Nutella',
    quantity: '400 g e',
    image_front_small_url: 'https://images.openfoodfacts.org/images/products/301/762/042/2003/front_en.879.200.jpg',
    countries_tags: ['en:belgium', 'en:france'],
    nutriments: { carbohydrates_100g: 57.5, sugars_100g: 56.3, 'energy-kcal_100g': 539 },
  },
}

describe('parseOffResponse', () => {
  it('reads name, brand, carbohydrate and energy', () => {
    expect(parseOffResponse(nutella)).toEqual({
      name: 'Nutella',
      brand: 'Ferrero',
      unit: 'g',
      carbsPer100: 57.5, // never the sugars line
      kcalPer100: 539,
      imageUrl: nutella.product.image_front_small_url,
      countryTags: ['en:belgium', 'en:france'],
      needsLabelCheck: false,
    })
  })

  it('a missing carbohydrate value stays null, it is not turned into 0', () => {
    const r = parseOffResponse({ status: 1, product: { product_name: 'X', nutriments: { sugars_100g: 3 } } })
    expect(r?.carbsPer100).toBeNull()
  })

  it('values outside 0–100 are dropped', () => {
    const r = parseOffResponse({ status: 1, product: { nutriments: { carbohydrates_100g: 250 } } })
    expect(r?.carbsPer100).toBeNull()
    const s = parseOffResponse({ status: 1, product: { nutriments: { carbohydrates_100g: '12' } } })
    expect(s?.carbsPer100).toBeNull() // a string is not trusted either
  })

  it.each([
    ['1 l', 'ml'],
    ['330 ml', 'ml'],
    ['1,5L', 'ml'],
    ['400 g', 'g'],
    ['', 'g'],
  ])('quantity %j -> %s', (quantity, unit) => {
    expect(parseOffResponse({ status: 1, product: { quantity } })?.unit).toBe(unit)
  })

  it('product not found', () => {
    expect(parseOffResponse({ status: 0, status_verbose: 'product not found' })).toBeNull()
    expect(parseOffResponse(null)).toBeNull()
    expect(parseOffResponse('x')).toBeNull()
  })

  it('only accepts pictures from Open Food Facts', () => {
    const r = parseOffResponse({ status: 1, product: { image_front_small_url: 'https://evil.example/x.jpg' } })
    expect(r?.imageUrl).toBeNull()
  })
})

describe('non-EU labelling is flagged for checking', () => {
  it('EU countries need no extra flag', () => {
    expect(needsLabelCheck(['en:latvia'])).toBe(false)
    expect(needsLabelCheck(['en:united-states', 'en:germany'])).toBe(false)
  })
  it('US-only, or unknown country, is flagged', () => {
    expect(needsLabelCheck(['en:united-states'])).toBe(true)
    expect(needsLabelCheck([])).toBe(true)
  })
})

describe('fetchOffProduct', () => {
  beforeEach(() => resetRateLimit())

  const reply = (status: number, body: unknown = {}) =>
    vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }))

  it('asks only for the fields it needs and identifies the app', async () => {
    const fetchMock = reply(200, nutella)
    const out = await fetchOffProduct('3017620422003', fetchMock as unknown as typeof fetch)
    expect(out.kind).toBe('found')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain('/api/v2/product/3017620422003.json?fields=')
    expect(url).toContain('nutriments')
    expect((init as RequestInit).headers).toEqual({ 'X-User-Agent': 'Hidrats/0.1 (family web app)' })
  })

  it('unknown product, rate limit from the server, and network failure', async () => {
    expect(await fetchOffProduct('1', reply(404) as unknown as typeof fetch)).toEqual({ kind: 'not-found' })
    expect(await fetchOffProduct('1', reply(200, { status: 0 }) as unknown as typeof fetch)).toEqual({
      kind: 'not-found',
    })
    expect(await fetchOffProduct('1', reply(429) as unknown as typeof fetch)).toEqual({
      kind: 'error',
      reason: 'busy',
    })
    expect(await fetchOffProduct('1', reply(500) as unknown as typeof fetch)).toEqual({
      kind: 'error',
      reason: 'network',
    })
    const offline = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await fetchOffProduct('1', offline as unknown as typeof fetch)).toEqual({
      kind: 'error',
      reason: 'network',
    })
  })

  it('stops itself at 12 requests a minute, below their limit of 15', async () => {
    let t = 1_000_000
    const fetchMock = reply(404)
    for (let i = 0; i < 12; i++) await fetchOffProduct('1', fetchMock as unknown as typeof fetch, () => t)
    expect(fetchMock).toHaveBeenCalledTimes(12)
    const blocked = await fetchOffProduct('1', fetchMock as unknown as typeof fetch, () => t)
    expect(blocked).toEqual({ kind: 'error', reason: 'busy' })
    expect(fetchMock).toHaveBeenCalledTimes(12)
    t += 61_000
    await fetchOffProduct('1', fetchMock as unknown as typeof fetch, () => t)
    expect(fetchMock).toHaveBeenCalledTimes(13)
  })
})
