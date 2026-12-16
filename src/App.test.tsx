// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'
import { db } from './db/db'

afterEach(async () => {
  cleanup()
  await db.products.clear()
  await db.targets.clear()
})

const field = (name: RegExp) => screen.getByLabelText(name)

describe('the whole flow through the real screens', () => {
  it('target -> products -> meal with a filling food', async () => {
    const user = userEvent.setup()
    render(<App />)

    // 1. No target yet: the app asks for one and shows no default.
    await user.click(await screen.findByRole('radio', { name: 'Brokastis' }))
    expect(await screen.findByText('Šai maltītei vēl nav mērķa.')).toBeTruthy()

    // 2. Settings: type a target. A confirmation is required.
    await user.click(screen.getByRole('button', { name: 'Iestatījumi' }))
    await user.click(await screen.findByRole('button', { name: /Brokastis/ }))
    await user.type(field(/Ogļhidrāti maltītē/), '45,5')
    await user.click(screen.getByRole('button', { name: 'Saglabāt' }))
    expect(await screen.findByText('Mainīt mērķi?')).toBeTruthy()
    expect(await db.targets.count()).toBe(0) // not saved before confirming
    await user.click(screen.getByRole('button', { name: 'Apstiprināt' }))
    await waitFor(async () => expect((await db.targets.get('breakfast'))?.carbs).toBe(45.5))

    // 3. Pantry: two confirmed foods and one that has not been checked.
    await user.click(screen.getByRole('button', { name: 'Pieliekamais' }))
    const addProduct = async (name: string, unit: 'g' | 'ml', carbs: string, confirm: boolean) => {
      await user.click(await screen.findByRole('button', { name: 'Pievienot produktu' }))
      await user.type(field(/^Nosaukums/), name)
      await user.click(screen.getByRole('radio', { name: unit }))
      await user.type(field(/^Ogļhidrāti/), carbs)
      if (confirm) await user.click(screen.getByRole('switch', { name: /pārbaudījis/ }))
      await user.click(screen.getByRole('button', { name: 'Saglabāt' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
    await addProduct('Auzu pārslas', 'g', '60', true)
    await addProduct('Piens', 'ml', '5', true)
    await addProduct('Maize', 'g', '45', false)

    const products = await db.products.toArray()
    expect(products.map((p) => [p.name, p.confirmed])).toEqual(
      expect.arrayContaining([
        ['Auzu pārslas', true],
        ['Piens', true],
        ['Maize', false],
      ]),
    )
    expect(await screen.findByText('Jāpārbauda')).toBeTruthy() // the unchecked food is marked

    // 4. Meal: 200 ml milk fixed, oats fill the rest.
    await user.click(screen.getByRole('button', { name: 'Maltīte' }))
    await user.click(await screen.findByRole('radio', { name: 'Brokastis' }))

    await user.click(await screen.findByRole('button', { name: 'Pievienot produktu' }))
    const picker = await screen.findByRole('dialog')
    // The unchecked food is listed, but cannot be chosen.
    expect(within(picker).queryByRole('button', { name: /Maize/ })).toBeNull()
    expect(within(picker).getByText('Maize')).toBeTruthy()
    await user.click(within(picker).getByRole('button', { name: /Piens/ }))

    await user.click(screen.getByRole('button', { name: 'Pievienot produktu' }))
    await user.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: /Auzu pārslas/ }))

    await user.click(screen.getAllByRole('button', { name: 'Aizpildīt atlikumu' })[1])
    await user.type(field(/^Daudzums/), '200')

    // 200 ml × 5 = 10 g carbs. Left: 35.5 g -> 59.17 g oats, shown as 59 g = 35.4 g carbs.
    expect(await screen.findByText('59 g')).toBeTruthy()
    expect(screen.getByText('200 ml')).toBeTruthy()
    expect(screen.getByText('45,4 g ogļhidrātu')).toBeTruthy()
    expect(screen.getByText('Līdz mērķim vēl 0,1 g.')).toBeTruthy()
  })
})
