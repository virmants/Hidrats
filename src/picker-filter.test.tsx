// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'
import { db } from './db/db'
import { blankProduct } from './services/lookup'

afterEach(async () => {
  cleanup()
  await db.products.clear()
  await db.targets.clear()
})

const food = (name: string, extra: object) => ({
  ...blankProduct(null),
  id: name,
  name,
  carbsPer100: 20,
  confirmed: true,
  confirmedAt: 1,
  ...extra,
})

describe('meal picker filters', () => {
  it('"Mājās" shows only foods marked as at home; the others come back with "Visi"', async () => {
    await db.targets.put({ mealType: 'breakfast', carbs: 40 })
    await db.products.bulkAdd([
      food('Rīsi', { atHome: true }),
      food('Auzu pārslas', { atHome: false, favourite: true }),
      food('Maize', { atHome: true }),
    ])
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('radio', { name: 'Brokastis' }))
    await user.click(await screen.findByRole('button', { name: 'Pievienot produktu' }))
    const picker = await screen.findByRole('dialog')

    await user.click(within(picker).getByRole('radio', { name: 'Mājās' }))
    expect(within(picker).getByRole('button', { name: /Rīsi/ })).toBeTruthy()
    expect(within(picker).getByRole('button', { name: /Maize/ })).toBeTruthy()
    expect(within(picker).queryByRole('button', { name: /Auzu/ })).toBeNull()

    await user.click(within(picker).getByRole('radio', { name: 'Favorīti' }))
    expect(within(picker).getByRole('button', { name: /Auzu/ })).toBeTruthy()
    expect(within(picker).queryByRole('button', { name: /Rīsi/ })).toBeNull()

    await user.click(within(picker).getByRole('radio', { name: 'Visi' }))
    expect(within(picker).getAllByRole('button', { name: /Rīsi|Maize|Auzu/ })).toHaveLength(3)
  })
})
