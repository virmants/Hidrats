// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { buildBackup, buildShare, parseBundle } from './core/exchange'
import { db } from './db/db'
import type { Product } from './db/models'
import { blankProduct } from './services/lookup'

afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await db.products.clear()
  await db.targets.clear()
  await db.savedMeals.clear()
})

const food = (name: string, extra: Partial<Product> = {}): Product => ({
  ...blankProduct(null),
  id: name,
  name,
  carbsPer100: 20,
  confirmed: true,
  confirmedAt: 1,
  ...extra,
})

const openSettings = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(await screen.findByRole('button', { name: 'Iestatījumi' }))

const jsonFile = (value: unknown) => new File([JSON.stringify(value)], 'x.json', { type: 'application/json' })

describe('import from another family phone', () => {
  it('shows what will happen, then adds the products as checked and not at home', async () => {
    const file = jsonFile(buildShare([food('Auzu pārslas'), food('Piens', { carbsPer100: 4.8, unit: 'ml' })], [], new Set(['Auzu pārslas', 'Piens']), new Set()))
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.upload(await screen.findByLabelText('Importēt no faila'), file)

    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/Jauni produkti: 2/)).toBeTruthy()
    expect(await db.products.count()).toBe(0) // nothing yet: the adult has not agreed
    await user.click(within(dialog).getByRole('button', { name: 'Importēt' }))

    const stored = await db.products.toArray()
    expect(stored.map((p) => p.name).sort()).toEqual(['Auzu pārslas', 'Piens'])
    expect(stored.every((p) => p.confirmed && !p.atHome && !p.favourite)).toBe(true)
  })

  it('says so when the file is not from this app', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.upload(await screen.findByLabelText('Importēt no faila'), jsonFile({ hello: 'world' }))
    expect(await screen.findByText('Šis fails nav no Hidrats lietotnes.')).toBeTruthy()
    expect(await db.products.count()).toBe(0)
  })

  it('does not take a backup file as a share file', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.upload(await screen.findByLabelText('Importēt no faila'), jsonFile(buildBackup([food('A')], [], [])))
    expect(await screen.findByText(/Šī ir rezerves kopija/)).toBeTruthy()
  })
})

describe('backup and restore', () => {
  it('replaces everything on the phone, including targets, after the adult agrees', async () => {
    await db.products.add(food('Vecais'))
    await db.targets.put({ mealType: 'lunch', carbs: 10 })
    const backup = buildBackup([food('Jaunais')], [], [{ mealType: 'breakfast', carbs: 45 }])
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.upload(await screen.findByLabelText('Atjaunot no rezerves kopijas'), jsonFile(backup))
    const dialog = await screen.findByRole('alertdialog')
    expect(await db.products.count()).toBe(1)
    expect((await db.products.toArray())[0].name).toBe('Vecais') // not yet
    await user.click(within(dialog).getByRole('button', { name: 'Atjaunot' }))

    expect((await db.products.toArray()).map((p) => p.name)).toEqual(['Jaunais'])
    expect(await db.targets.toArray()).toEqual([{ mealType: 'breakfast', carbs: 45 }])
  })

  it('makes a backup file with everything in it', async () => {
    await db.products.add(food('A'))
    await db.targets.put({ mealType: 'lunch', carbs: 60 })
    let sent: File | undefined
    vi.stubGlobal('navigator', {
      ...navigator,
      canShare: () => true,
      share: async (data: ShareData) => {
        sent = data.files?.[0]
      },
    })
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(await screen.findByRole('button', { name: 'Saglabāt rezerves kopiju' }))
    await vi.waitFor(() => expect(sent).toBeTruthy())
    const parsed = parseBundle(await sent!.text())
    expect(parsed.ok && parsed.bundle.kind).toBe('backup')
    expect(parsed.ok && parsed.bundle.targets).toEqual([{ mealType: 'lunch', carbs: 60 }])
    expect(sent!.name).toMatch(/^hidrats-rezerves-kopija-\d{4}-\d{2}-\d{2}\.json$/)
  })
})

describe('sharing with another family phone', () => {
  it('sends only checked products', async () => {
    await db.products.bulkAdd([food('Pārbaudīts'), food('Nepārbaudīts', { confirmed: false })])
    let sent: File | undefined
    vi.stubGlobal('navigator', {
      ...navigator,
      canShare: () => true,
      share: async (data: ShareData) => {
        sent = data.files?.[0]
      },
    })
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(await screen.findByRole('button', { name: 'Kopīgot produktus un maltītes' }))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.queryByText('Nepārbaudīts')).toBeNull()
    await user.click(sheet.getByRole('button', { name: 'Kopīgot' }))
    await vi.waitFor(() => expect(sent).toBeTruthy())
    const parsed = parseBundle(await sent!.text())
    expect(parsed.ok && parsed.bundle.products.map((p) => p.name)).toEqual(['Pārbaudīts'])
  })
})
