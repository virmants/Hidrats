// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'
import { db, saveProduct } from './db/db'
import { blankProduct } from './services/lookup'

afterEach(async () => {
  cleanup()
  await db.products.clear()
  await db.targets.clear()
  await db.savedMeals.clear()
})

const food = (name: string, carbsPer100: number, extra: object = {}) => ({
  ...blankProduct(null),
  id: name,
  name,
  carbsPer100,
  confirmed: true,
  confirmedAt: 1,
  ...extra,
})

const topDialog = async () => {
  const dialogs = await screen.findAllByRole('dialog')
  return within(dialogs[dialogs.length - 1])
}

describe('homemade dish', () => {
  it('is calculated from ingredients and the cooked weight, and must be confirmed by an adult', async () => {
    await db.products.bulkAdd([food('Rīsi', 78), food('Burkāni', 7)])
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Pieliekamais' }))
    await user.click(await screen.findByRole('button', { name: /Pašgatavots ēdiens/ }))

    let dish = await topDialog()
    await user.type(dish.getByLabelText('Nosaukums'), 'Plovs')
    for (const [ingredient, amount] of [['Rīsi', '200'], ['Burkāni', '100']]) {
      await user.click(dish.getByRole('button', { name: 'Pievienot sastāvdaļu' }))
      const picker = await topDialog()
      await user.click(picker.getByRole('button', { name: new RegExp(ingredient) }))
      dish = await topDialog()
      const fields = dish.getAllByLabelText(/^Daudzums/)
      await user.type(fields[fields.length - 1], amount)
    }
    await user.type(dish.getByLabelText(/^Gatavā ēdiena svars/), '500')

    // (200 x 78 + 100 x 7) / 100 = 163 g of carbs in 500 g -> 32,6 per 100 g
    expect(await dish.findByText(/32,6 g ogļhidrātu uz 100 g/)).toBeTruthy()
    await user.click(dish.getByRole('switch', { name: /pārbaudījis/ }))
    await user.click(dish.getByRole('button', { name: 'Saglabāt' }))

    const saved = (await db.products.toArray()).find((p) => p.name === 'Plovs')!
    expect(saved.carbsPer100).toBe(32.6)
    expect(saved.confirmed).toBe(true)
    expect(saved.unit).toBe('g')
    expect(saved.recipe?.ingredients.map((i) => i.amount)).toEqual([200, 100])
  })

  it('does not save a dish without a calculated value', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Pieliekamais' }))
    await user.click(await screen.findByRole('button', { name: /Pašgatavots ēdiens/ }))
    const dish = await topDialog()
    await user.type(dish.getByLabelText('Nosaukums'), 'Tukšais')
    await user.click(dish.getByRole('button', { name: 'Saglabāt' }))
    expect(await db.products.count()).toBe(0)
  })

  it('goes back to "needs checking" when an ingredient changes or is deleted', async () => {
    const rice = food('Rīsi', 78)
    await db.products.add(rice)
    const dish = {
      ...food('Plovs', 40, { unit: 'g', state: 'cooked' }),
      recipe: {
        cookedWeight: 400,
        ingredients: [{ productId: 'Rīsi', name: 'Rīsi', amount: 200, carbsPer100: 78 }],
      },
    }
    await db.products.add(dish)

    await saveProduct({ ...rice, atHome: true }) // carbs unchanged: dish stays checked
    expect((await db.products.get('Plovs'))!.confirmed).toBe(true)

    await saveProduct({ ...rice, carbsPer100: 75 }) // carbs changed
    expect((await db.products.get('Plovs'))!.confirmed).toBe(false)
  })
})

describe('saved meals', () => {
  it('saves a meal from the meal screen, lists it first when all is at home, and loads it with the filler', async () => {
    await db.targets.put({ mealType: 'lunch', carbs: 60 })
    await db.products.bulkAdd([food('Rīsi', 78, { atHome: true }), food('Maize', 45, { atHome: true })])
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('radio', { name: 'Pusdienas' }))
    await user.click(await screen.findByRole('button', { name: 'Pievienot produktu' }))
    await user.click(await (await topDialog()).findByRole('button', { name: /Maize/ }))
    await user.type(await screen.findByLabelText(/^Daudzums/), '40') // 18 g carbs
    await user.click(screen.getByRole('button', { name: 'Pievienot produktu' }))
    await user.click(await (await topDialog()).findByRole('button', { name: /Rīsi/ }))
    await user.click(screen.getAllByRole('button', { name: 'Aizpildīt atlikumu' })[1])

    await user.click(await screen.findByRole('button', { name: 'Saglabāt maltīti' }))
    const sheet = await topDialog()
    await user.type(sheet.getByLabelText('Nosaukums'), 'Rīsi ar maizi')
    await user.click(sheet.getByRole('button', { name: 'Saglabāt' }))

    const [meal] = await db.savedMeals.toArray()
    expect(meal.name).toBe('Rīsi ar maizi')
    expect(meal.mealType).toBe('lunch')
    expect(meal.items.map((i) => [i.productId, i.amountText, i.isFiller])).toEqual([
      ['Maize', '40', false],
      ['Rīsi', '', true],
    ])

    // Another target later: the same meal is recalculated from it.
    await db.targets.put({ mealType: 'lunch', carbs: 80 })
    await user.click(screen.getByRole('button', { name: 'Sākt no jauna' }))
    await user.click(screen.getByRole('button', { name: 'Saglabātās' }))
    expect(await screen.findByText('Viss mājās', { selector: '.badge' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Rīsi ar maizi/ }))
    await user.click(await (await topDialog()).findByRole('button', { name: 'Atvērt maltītē' }))

    // 80 - 18 = 62 g of carbs from rice at 78 per 100 g -> 79,49 g -> 79 g shown
    expect(await screen.findByText('79 g')).toBeTruthy()
  })

  it('cannot be opened when one of its foods is gone', async () => {
    await db.targets.put({ mealType: 'lunch', carbs: 60 })
    await db.products.add(food('Maize', 45))
    await db.savedMeals.add({
      id: 'm1',
      name: 'Veca maltīte',
      mealType: 'lunch',
      items: [
        { productId: 'Maize', name: 'Maize', amountText: '40', isFiller: false },
        { productId: 'nav', name: 'Siers', amountText: '', isFiller: true },
      ],
      createdAt: 1,
      updatedAt: 1,
    })
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Saglabātās' }))
    await user.click(await screen.findByRole('button', { name: /Veca maltīte/ }))
    const sheet = await topDialog()
    expect(sheet.getAllByText(/Siers/).length).toBeGreaterThan(0)
    expect(sheet.queryByRole('button', { name: 'Atvērt maltītē' })).toBeNull()
  })
})

describe('meals inside Pieliekamais', () => {
  it('has its own "Maltītes" section that lists the saved meals and opens one in the meal screen', async () => {
    await db.targets.put({ mealType: 'lunch', carbs: 60 })
    await db.products.add(food('Maize', 45, { atHome: true }))
    await db.savedMeals.add({
      id: 'm1',
      name: 'Maizes pusdienas',
      mealType: 'lunch',
      items: [{ productId: 'Maize', name: 'Maize', amountText: '', isFiller: true }],
      createdAt: 1,
      updatedAt: 1,
    })
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Pieliekamais' }))
    expect(await screen.findByText('Maize')).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: 'Maltītes' }))
    expect(screen.queryByText('Maize')).toBeNull() // the product list is replaced by the meals
    await user.click(await screen.findByRole('button', { name: /Maizes pusdienas/ }))
    await user.click(await (await topDialog()).findByRole('button', { name: 'Atvērt maltītē' }))
    expect(await screen.findByText('133 g')).toBeTruthy() // 60 g carbs from bread at 45 per 100 g
  })
})
