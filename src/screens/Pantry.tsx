import { useMemo, useState } from 'react'
import { fold, useProducts } from '../db/hooks'
import { toggleAtHome, toggleFavourite } from '../db/db'
import type { Product, SavedMeal } from '../db/models'
import { formatNumber, lv } from '../i18n/lv'
import { Segmented } from '../ui/Controls'
import { DishForm } from './DishForm'
import { SavedMealsList } from './SavedMeals'
import { ProductForm } from './ProductForm'

type Filter = 'all' | 'favourites' | 'home'

const heart = (filled: boolean) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" width="24" height="24">
    <path
      d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.8a4.3 4.3 0 0 1 7.5 2.7c0 5.4-7.5 10-7.5 10z"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
)

const house = (filled: boolean) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" width="24" height="24">
    <path
      d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
)

export function Pantry({
  hasMealInProgress,
  onOpenMeal,
}: {
  hasMealInProgress: boolean
  onOpenMeal: (meal: SavedMeal) => void
}) {
  const [section, setSection] = useState<'products' | 'meals'>('products')
  const products = useProducts()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<Product | 'new' | 'new-dish' | null>(null)

  const visible = useMemo(() => {
    const q = fold(query.trim())
    return (products ?? []).filter((p) => {
      if (filter === 'favourites' && !p.favourite) return false
      if (filter === 'home' && !p.atHome) return false
      return q === '' || fold(p.name).includes(q)
    })
  }, [products, query, filter])

  return (
    <main className="screen">
      <div className="title-row">
        <h1 className="large-title">{lv.titles.pantry}</h1>
        {section === 'products' ? (
        <button
          type="button"
          className="round-button"
          aria-label={lv.pantry.addProduct}
          onClick={() => setEditing('new')}
        >
          +
        </button>
        ) : null}
      </div>

      <Segmented
        label={lv.titles.pantry}
        value={section}
        onChange={setSection}
        options={[
          { value: 'products', label: lv.pantry.sectionProducts },
          { value: 'meals', label: lv.pantry.sectionMeals },
        ]}
      />
      <div className="spacer" />

      {section === 'meals' ? (
        <SavedMealsList hasMealInProgress={hasMealInProgress} onOpen={onOpenMeal} />
      ) : (
        <>

      <input
        type="search"
        className="search"
        placeholder={lv.pantry.searchPlaceholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        enterKeyHint="search"
      />

      <button type="button" className="text-button" onClick={() => setEditing('new-dish')}>
        + {lv.dish.add}
      </button>

      <Segmented
        label={lv.pantry.filterLabel}
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: lv.pantry.filterAll },
          { value: 'favourites', label: lv.pantry.filterFavourites },
          { value: 'home', label: lv.pantry.filterAtHome },
        ]}
      />
      <div className="spacer" />

      {products && products.length === 0 ? (
        <div className="empty-state">
          <p className="strong">{lv.pantry.empty}</p>
          <p className="secondary">{lv.pantry.emptyHint}</p>
        </div>
      ) : visible.length === 0 ? (
        <p className="secondary center">{lv.pantry.noResults}</p>
      ) : (
        <ul className="group list">
          {visible.map((p) => (
            <li key={p.id} className="row product-row">
              <button type="button" className="product-main" onClick={() => setEditing(p)}>
                <span className="product-name">{p.name}</span>
                <span className="secondary product-sub">
                  {p.carbsPer100 === null
                    ? lv.pantry.carbsMissing
                    : lv.pantry.carbsPer(formatNumber(p.carbsPer100, 2), p.unit)}
                  {p.recipe ? ` · ${lv.dish.tag}` : p.state !== 'as-sold' ? ` · ${lv.foodStates[p.state].toLowerCase()}` : ''}
                </span>
                {!p.confirmed ? <span className="badge">{lv.pantry.needsCheck}</span> : null}
              </button>
              <button
                type="button"
                className={`icon-toggle${p.atHome ? ' on' : ''}`}
                aria-pressed={p.atHome}
                aria-label={p.atHome ? lv.pantry.unmarkAtHome : lv.pantry.markAtHome}
                onClick={() => toggleAtHome(p.id)}
              >
                {house(p.atHome)}
              </button>
              <button
                type="button"
                className={`icon-toggle${p.favourite ? ' on' : ''}`}
                aria-pressed={p.favourite}
                aria-label={p.favourite ? lv.pantry.unmarkFavourite : lv.pantry.markFavourite}
                onClick={() => toggleFavourite(p.id)}
              >
                {heart(p.favourite)}
              </button>
            </li>
          ))}
        </ul>
      )}

        </>
      )}

      {editing === 'new-dish' || (editing && editing !== 'new' && editing.recipe) ? (
        <DishForm product={editing === 'new-dish' ? null : (editing as Product)} onClose={() => setEditing(null)} />
      ) : editing ? (
        <ProductForm product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </main>
  )
}
