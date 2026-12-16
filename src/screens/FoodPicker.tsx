import { useState } from 'react'
import { isUsable } from '../core/calc'
import type { Product } from '../db/models'
import { fold } from '../db/hooks'
import { formatNumber, lv } from '../i18n/lv'
import { Sheet } from '../ui/Sheet'
import { ScanFlow } from './ScanFlow'

/** Pick a food for the meal. Only foods with a confirmed carb value can be chosen. */
export function FoodPicker({
  products,
  alreadyAdded,
  onPick,
  onClose,
}: {
  products: Product[]
  alreadyAdded: Set<string>
  onPick: (product: Product) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [scanning, setScanning] = useState(false)
  const q = fold(query.trim())
  const matches = products.filter((p) => q === '' || fold(p.name).includes(q))

  // Foods that are at home first, then favourites, then A–Z (the list arrives sorted A–Z).
  const rank = (p: Product) => (p.atHome ? 0 : 2) + (p.favourite ? 0 : 1)
  const usable = matches.filter(isUsable).sort((a, b) => rank(a) - rank(b))
  const needsCheck = matches.filter((p) => !isUsable(p))

  const detail = (p: Product) =>
    p.carbsPer100 === null ? '' : lv.pantry.carbsPer(formatNumber(p.carbsPer100, 2), p.unit)

  return (
    <Sheet title={lv.meal.picker.title} onClose={onClose}>
      <button type="button" className="button scan-button" onClick={() => setScanning(true)}>
        {lv.meal.picker.scan}
      </button>
      <input
        type="search"
        className="search"
        placeholder={lv.pantry.searchPlaceholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {products.every((p) => !isUsable(p)) ? (
        <p className="secondary center">{lv.meal.picker.noneUsable}</p>
      ) : null}

      {usable.length > 0 ? (
        <ul className="group list">
          {usable.map((p) => {
            const added = alreadyAdded.has(p.id)
            return (
              <li key={p.id}>
                <button
                  type="button"
                  className="row row-button-full"
                  disabled={added}
                  onClick={() => onPick(p)}
                >
                  <span className="grow">
                    <span className="product-name">{p.name}</span>
                    <span className="secondary product-sub">{detail(p)}</span>
                  </span>
                  {added ? <span className="secondary">{lv.meal.picker.alreadyAdded}</span> : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}

      {needsCheck.length > 0 ? (
        <>
          <h2 className="group-header">{lv.meal.picker.needsCheckSection}</h2>
          <ul className="group list dimmed">
            {needsCheck.map((p) => (
              <li key={p.id} className="row">
                <span className="grow">
                  <span className="product-name">{p.name}</span>
                  <span className="secondary product-sub">{lv.pantry.needsCheck}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {scanning ? (
        <ScanFlow
          // A checked product goes straight into the meal. If it is already in the meal, just close.
          onResult={(product) => (alreadyAdded.has(product.id) ? onClose() : onPick(product))}
          onClose={() => setScanning(false)}
        />
      ) : null}
    </Sheet>
  )
}
