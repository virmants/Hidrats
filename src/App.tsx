import { useState } from 'react'
import { lv } from './i18n/lv'
import { newId } from './db/db'
import type { Product } from './db/models'
import { MealBuilder } from './screens/MealBuilder'
import { initialMealState, type MealState } from './screens/mealState'
import { Pantry } from './screens/Pantry'
import { Scan } from './screens/Scan'
import { Settings } from './screens/Settings'
import { TabBar, type TabId } from './ui/TabBar'

const TAB_ORDER: TabId[] = ['scan', 'pantry', 'meal', 'saved', 'settings']

function Placeholder({ title }: { title: string }) {
  return (
    <main className="screen">
      <h1 className="large-title">{title}</h1>
      <div className="group">
        <div className="row secondary">{lv.comingSoon}</div>
      </div>
    </main>
  )
}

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

  return (
    <div className="app">
      {/* key= re-mounts the screen so it fades in when the tab changes */}
      {tab === 'pantry' ? (
        <Pantry key={tab} />
      ) : tab === 'meal' ? (
        <MealBuilder key={tab} state={meal} onChange={setMeal} onOpenSettings={() => setTab('settings')} />
      ) : tab === 'scan' ? (
        <Scan key={tab} onAddToMeal={addToMeal} />
      ) : tab === 'settings' ? (
        <Settings key={tab} />
      ) : (
        <Placeholder key={tab} title={lv.titles[tab]} />
      )}
      <TabBar
        tabs={TAB_ORDER.map((id) => ({ id, label: lv.tabs[id] }))}
        current={tab}
        onChange={setTab}
      />
    </div>
  )
}
