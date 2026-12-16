// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { blankProduct } from './services/lookup'
import { db } from './db/db'
import { resetRateLimit } from './services/openFoodFacts'

const NUTELLA = '3017620422003'
const OTHER = '4006381333931'

const offReply = {
  status: 1,
  product: {
    product_name: 'Nutella',
    brands: 'Ferrero',
    quantity: '400 g',
    countries_tags: ['en:latvia'],
    nutriments: { carbohydrates_100g: 57.5, 'energy-kcal_100g': 539 },
  },
}

beforeEach(async () => {
  resetRateLimit()
  await db.targets.put({ mealType: 'breakfast', carbs: 45 })
})

afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await db.products.clear()
  await db.targets.clear()
})

/** Meal tab -> Brokastis -> picker -> scan sheet. The camera is not available in tests, so we type the number. */
async function openScanSheet(user: ReturnType<typeof userEvent.setup>) {
  render(<App />)
  await user.click(await screen.findByRole('radio', { name: 'Brokastis' }))
  await user.click(await screen.findByRole('button', { name: 'Pievienot produktu' }))
  await user.click(await screen.findByRole('button', { name: 'Skenēt svītrkodu' }))
  // No camera in the test browser: the app says so and keeps the number field.
  expect(await screen.findByText(/Kamera nav pieejama/)).toBeTruthy()
}

const typeCode = async (user: ReturnType<typeof userEvent.setup>, code: string) => {
  await user.type(screen.getByLabelText(/^Svītrkods/), code)
  await user.click(screen.getByRole('button', { name: 'Meklēt' }))
}

describe('scanning from the Maltīte picker', () => {
  it('a product already in the pantry goes straight into the meal, with no web request', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await db.products.add({
      ...blankProduct(NUTELLA),
      name: 'Nutella',
      carbsPer100: 57.5,
      confirmed: true,
      confirmedAt: 1,
    })
    const user = userEvent.setup()
    await openScanSheet(user)
    await typeCode(user, NUTELLA)

    // Added to the meal, picker closed, and the amount field is waiting.
    const amount = await screen.findByLabelText(/^Daudzums/)
    expect(screen.getByText('Nutella')).toBeTruthy()
    expect(amount).toBe(document.activeElement)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()

    // Typing the amount gives the result: 40 g × 57,5 ÷ 100 = 23 g carbs.
    await user.type(amount, '40')
    expect(await screen.findByText('23 g ogļhidrātu')).toBeTruthy()
  })

  it('a new product is looked up, checked by an adult, saved and added', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(offReply), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    await openScanSheet(user)
    await typeCode(user, OTHER)

    // The check screen shows the online value, and nothing is confirmed yet.
    expect(await screen.findByText('Open Food Facts: 57,5 g ogļhidrātu uz 100 g')).toBeTruthy()
    const confirm = screen.getByRole('switch', { name: /pārbaudījis/ })
    expect(confirm.getAttribute('aria-checked')).toBe('false')
    expect((screen.getByLabelText(/^Nosaukums/) as HTMLInputElement).value).toBe('Nutella – Ferrero')
    expect(await db.products.count()).toBe(0) // nothing saved yet

    // Only the needed fields were requested, and the app identified itself.
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain(`/product/${OTHER}.json?fields=`)
    expect((init as RequestInit).headers).toHaveProperty('X-User-Agent')

    await user.click(confirm)
    await user.click(screen.getByRole('button', { name: 'Saglabāt' }))

    expect(await screen.findByLabelText(/^Daudzums/)).toBeTruthy()
    const saved = await db.products.where('barcode').equals(OTHER).first()
    expect(saved).toMatchObject({ name: 'Nutella – Ferrero', carbsPer100: 57.5, confirmed: true, source: 'openfoodfacts' })
  })

  it('a new product that is saved but not confirmed is NOT added to the meal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(offReply), { status: 200 })))
    const user = userEvent.setup()
    await openScanSheet(user)
    await typeCode(user, OTHER)
    await screen.findByText(/Open Food Facts: 57,5/)
    await user.click(screen.getByRole('button', { name: 'Saglabāt' })) // without confirming

    await waitFor(async () => expect(await db.products.count()).toBe(1))
    expect((await db.products.toArray())[0].confirmed).toBe(false)
    expect(screen.queryByLabelText(/^Daudzums/)).toBeNull()
  })

  it('not found online: the adult can type the details in', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 404 })))
    const user = userEvent.setup()
    await openScanSheet(user)
    await typeCode(user, OTHER)

    expect(await screen.findByText('Produkts netika atrasts')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Ievadīt pats' }))
    await user.type(screen.getByLabelText(/^Nosaukums/), 'Mājas biezputra')
    await user.type(screen.getByLabelText(/^Ogļhidrāti/), '14,5')
    await user.click(screen.getByRole('switch', { name: /pārbaudījis/ }))
    await user.click(screen.getByRole('button', { name: 'Saglabāt' }))

    expect(await screen.findByLabelText(/^Daudzums/)).toBeTruthy()
    const saved = await db.products.where('barcode').equals(OTHER).first()
    expect(saved).toMatchObject({ name: 'Mājas biezputra', carbsPer100: 14.5, confirmed: true, source: 'manual' })
  })

  it('no connection: says so and offers to type the details in', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const user = userEvent.setup()
    await openScanSheet(user)
    await typeCode(user, OTHER)
    expect(await screen.findByText('Neizdevās atrast produktu')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ievadīt pats' })).toBeTruthy()
  })

  it('a mistyped number is refused before anything is looked up', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    await openScanSheet(user)
    await typeCode(user, '3017620422004') // wrong last digit
    expect(await screen.findByText('Šis svītrkods nav derīgs. Pārbaudiet ciparus.')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a pantry product that is not checked yet opens the check screen, not the meal', async () => {
    vi.stubGlobal('fetch', vi.fn())
    await db.products.add({ ...blankProduct(NUTELLA), name: 'Nutella', carbsPer100: 57.5, confirmed: false })
    const user = userEvent.setup()
    await openScanSheet(user)
    await typeCode(user, NUTELLA)

    const dialog = (await screen.findAllByRole('dialog')).at(-1)!
    expect(within(dialog).getByText('Produkts')).toBeTruthy()
    expect(screen.queryByLabelText(/^Daudzums/)).toBeNull()
  })
})
