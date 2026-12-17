import { useState } from 'react'
import { lv } from './i18n/lv'
import { draftFromSaved } from './core/savedMeal'
import { newId } from './db/db'
import type { Product, SavedMeal } from './db/models'
import { MealBuilder } from './screens/MealBuilder'
import { initialMealState, type MealState } from './screens/mealState'
import { Pantry } from './screens/Pantry'
import { SavedMeals } from './screens/SavedMeals'
import { Scan } from './screens/Scan'
import { Settings } from './screens/Settings'
import { TabBar, type TabId } from './ui/TabBar'

const TAB_ORDER: TabId[] = ['scan', 'pantry', 'meal', 'saved', 'settings']

export default function App() {
  const [tab, setTab] = useState<TabId>('meal')
  // Kept here so the meal being built is still there after a visit to another tab.
  const [meal, setMeal] = useState<MealState>(() => initialMealState())

  // From the Scan tab: put the food into the meal (unless it is there already) and open Maltīte.
  const addToMeal = (product: Product) => {
    setMeal((m) =>
      m.draft.items.some((i) => i.productId === product.id)
        ? m
        : {
            ...m,
            draft: {
              ...m.draft,
              items: [...m.draft.items, { key: newId(), productId: product.id, amountText: '' }],
            },
          },
    )
    setTab('meal')
  }

  // From the Saved tab: the foods go into the meal screen, for the meal they were saved under.
  const openSaved = (saved: SavedMeal) => {
    setMeal({ mealType: saved.mealType, draft: draftFromSaved(saved.items, newId) })
    setTab('meal')
  }

  return (
    <div className="app">
      {/* key= re-mounts the screen so it fades in when the tab changes */}
      {tab === 'pantry' ? (
        <Pantry key={tab} hasMealInProgress={meal.draft.items.length > 0} onOpenMeal={openSaved} />
      ) : tab === 'meal' ? (
        <MealBuilder key={tab} state={meal} onChange={setMeal} onOpenSettings={() => setTab('settings')} />
      ) : tab === 'scan' ? (
        <Scan key={tab} onAddToMeal={addToMeal} />
      ) : tab === 'settings' ? (
        <Settings key={tab} />
      ) : (
        <SavedMeals key={tab} hasMealInProgress={meal.draft.items.length > 0} onOpen={openSaved} />
      )}
      <TabBar
        tabs={TAB_ORDER.map((id) => ({ id, label: lv.tabs[id] }))}
        current={tab}
        onChange={setTab}
      />
    </div>
  )
}
