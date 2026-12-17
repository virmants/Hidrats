import { useMemo, useState } from 'react'
import { availability } from '../core/savedMeal'
import { deleteMeal } from '../db/db'
import { useProducts, useSavedMeals } from '../db/hooks'
import type { SavedMeal } from '../db/models'
import { lv } from '../i18n/lv'
import { Segmented } from '../ui/Controls'
import { ConfirmDialog, Sheet } from '../ui/Sheet'

type Filter = 'all' | 'home'

/**
 * Saved meals. Those whose foods are all marked "at home" come first, so what can be cooked
 * right now is at the top. Opening one fills the meal screen; the amounts are worked out again
 * from the target that is set at that moment.
 */
/** The list itself, shown on the Saglabātās tab and inside Pieliekamais. */
export function SavedMealsList({
  hasMealInProgress,
  onOpen,
}: {
  hasMealInProgress: boolean
  onOpen: (meal: SavedMeal) => void
}) {
  const meals = useSavedMeals()
  const products = useProducts()
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<SavedMeal | null>(null)
  const [askReplace, setAskReplace] = useState(false)
  const [askDelete, setAskDelete] = useState(false)

  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products])
  const rows = useMemo(
    () =>
      (meals ?? [])
        .map((meal) => ({ meal, info: availability(meal.items, byId) }))
        .filter((r) => filter === 'all' || r.info.allAtHome)
        .sort((a, b) => Number(b.info.allAtHome) - Number(a.info.allAtHome)),
    [meals, byId, filter],
  )

  const open = (meal: SavedMeal) => {
    setSelected(null)
    setAskReplace(false)
    onOpen(meal)
  }

  const selectedInfo = selected ? availability(selected.items, byId) : null

  return (
    <>
      {meals && meals.length === 0 ? (
        <div className="empty-state">
          <p className="strong">{lv.saved.empty}</p>
          <p className="secondary">{lv.saved.emptyHint}</p>
        </div>
      ) : (
        <>
          <Segmented
            label={lv.pantry.filterLabel}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: lv.saved.filterAll },
              { value: 'home', label: lv.saved.filterHome },
            ]}
          />
          <div className="spacer" />
          {rows.length === 0 ? (
            <p className="secondary center">{lv.saved.noneAtHome}</p>
          ) : (
            <ul className="group list">
              {rows.map(({ meal, info }) => (
                <li key={meal.id}>
                  <button type="button" className="row row-button-full" onClick={() => setSelected(meal)}>
                    <span className="grow">
                      <span className="product-name">{meal.name}</span>
                      <span className="secondary product-sub">
                        {lv.mealTypes[meal.mealType]} · {lv.saved.foodCount(meal.items.length)}
                      </span>
                    </span>
                    {info.allAtHome ? <span className="badge">{lv.saved.allAtHome}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {selected && selectedInfo ? (
        <Sheet title={selected.name} onClose={() => setSelected(null)}>
          <ul className="group list">
            {selected.items.map((item, i) => (
              <li key={i} className="row">
                <span className="grow product-name">{byId.get(item.productId)?.name ?? item.name}</span>
                <span className="secondary">
                  {item.isFiller
                    ? lv.saved.fillsRest
                    : `${item.amountText} ${byId.get(item.productId)?.unit ?? 'g'}`}
                </span>
              </li>
            ))}
          </ul>
          <p className="secondary small center">{lv.saved.recalcNote}</p>
          <div className="spacer" />
          {selectedInfo.problems.length > 0 ? (
            <p className="secondary center">{lv.saved.unavailable(selectedInfo.problems.join(', '))}</p>
          ) : (
            <button
              type="button"
              className="button"
              onClick={() => (hasMealInProgress ? setAskReplace(true) : open(selected))}
            >
              {lv.saved.open}
            </button>
          )}
          <div className="spacer" />
          <div className="group">
            <button type="button" className="row-button danger-text" onClick={() => setAskDelete(true)}>
              {lv.saved.delete}
            </button>
          </div>
        </Sheet>
      ) : null}

      {askReplace && selected ? (
        <ConfirmDialog
          title={lv.saved.replaceTitle}
          message={lv.saved.replaceBody}
          confirmLabel={lv.saved.replace}
          onCancel={() => setAskReplace(false)}
          onConfirm={() => open(selected)}
        />
      ) : null}

      {askDelete && selected ? (
        <ConfirmDialog
          title={lv.saved.deleteTitle}
          message={lv.saved.deleteBody(selected.name)}
          confirmLabel={lv.common.delete}
          onCancel={() => setAskDelete(false)}
          onConfirm={async () => {
            await deleteMeal(selected.id)
            setAskDelete(false)
            setSelected(null)
          }}
        />
      ) : null}
    </>
  )
}

export function SavedMeals(props: { hasMealInProgress: boolean; onOpen: (meal: SavedMeal) => void }) {
  return (
    <main className="screen">
      <h1 className="large-title">{lv.titles.saved}</h1>
      <SavedMealsList {...props} />
    </main>
  )
}
