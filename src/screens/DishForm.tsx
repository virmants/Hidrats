import { useMemo, useState } from 'react'
import { roundHalfUp } from '../core/calc'
import { parseAmount } from '../core/parse'
import { dishCarbs, recipeIsStale } from '../core/recipe'
import { deleteProduct, newId, saveProduct } from '../db/db'
import { useProducts } from '../db/hooks'
import type { Product } from '../db/models'
import { fieldError, formatNumber, lv } from '../i18n/lv'
import { Note, Switch, TextRow } from '../ui/Controls'
import { ConfirmDialog, Sheet } from '../ui/Sheet'
import { FoodPicker } from './FoodPicker'

interface Line {
  key: string
  productId: string
  name: string
  amountText: string
}

/**
 * Add or edit a homemade dish: ingredients with amounts, plus the weight of the cooked dish.
 * The carbs per 100 g are calculated, never typed. An adult still confirms the result.
 */
export function DishForm({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const products = useProducts()
  const [name, setName] = useState(product?.name ?? '')
  const [lines, setLines] = useState<Line[]>(
    () =>
      product?.recipe?.ingredients.map((i) => ({
        key: newId(),
        productId: i.productId,
        name: i.name,
        amountText: formatNumber(i.amount, 3),
      })) ?? [],
  )
  const [cookedText, setCookedText] = useState(product?.recipe ? formatNumber(product.recipe.cookedWeight, 3) : '')
  const [confirmed, setConfirmed] = useState(product?.confirmed ?? false)
  const [favourite, setFavourite] = useState(product?.favourite ?? false)
  const [atHome, setAtHome] = useState(product?.atHome ?? false)
  const [picking, setPicking] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [askDelete, setAskDelete] = useState(false)

  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products])

  const parsedAmounts = lines.map((l) => parseAmount(l.amountText))
  const cooked = parseAmount(cookedText)
  const result = dishCarbs(
    lines.map((l, i) => {
      const p = byId.get(l.productId)
      const amount = parsedAmounts[i]
      return {
        amount: amount.ok ? amount.value : NaN,
        food: p ? { carbsPer100: p.carbsPer100, confirmed: p.confirmed } : undefined,
      }
    }),
    cooked.ok ? cooked.value : NaN,
  )
  // 2 decimals: the number the adult confirms is the number that is stored and used.
  const carbsPer100 = result.ok ? roundHalfUp(result.carbsPer100, 2) : null

  const stale =
    !!product?.recipe && products !== undefined && recipeIsStale(product.recipe, byId)

  // Any change to the recipe means the adult has to look at the new number again.
  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value)
    setConfirmed(false)
  }

  const addIngredient = (p: Product) => {
    setLines((current) => [...current, { key: newId(), productId: p.id, name: p.name, amountText: '' }])
    setConfirmed(false)
    setPicking(false)
  }

  const problemText = (): string | null => {
    if (result.ok) return null
    if (result.problem === 'bad-amount' && lines.length > 0) {
      const bad = parsedAmounts.findIndex((a) => !a.ok)
      if (bad >= 0 && lines[bad].amountText.trim() !== '') {
        const failure = parsedAmounts[bad]
        if (!failure.ok) return fieldError('amount', failure.reason)
      }
    }
    return lv.dish.problems[result.problem]
  }

  const save = async () => {
    setAttempted(true)
    if (name.trim() === '' || !result.ok || carbsPer100 === null) return
    const now = Date.now()
    const isConfirmed = confirmed
    const saved: Product = {
      id: product?.id ?? newId(),
      name: name.trim(),
      unit: 'g',
      state: 'cooked',
      carbsPer100,
      kcalPer100: null,
      confirmed: isConfirmed,
      confirmedAt: isConfirmed ? (product?.confirmed && !stale ? (product.confirmedAt ?? now) : now) : null,
      favourite,
      atHome,
      barcode: null,
      imageUrl: null,
      source: 'manual',
      recipe: {
        cookedWeight: (cooked as { value: number }).value,
        ingredients: lines.map((l, i) => ({
          productId: l.productId,
          name: byId.get(l.productId)?.name ?? l.name,
          amount: (parsedAmounts[i] as { value: number }).value,
          carbsPer100: byId.get(l.productId)!.carbsPer100 as number,
        })),
      },
      createdAt: product?.createdAt ?? now,
      updatedAt: now,
    }
    await saveProduct(saved)
    onClose()
  }

  const nameError = attempted && name.trim() === '' ? lv.dish.nameRequired : null

  return (
    <>
      <Sheet
        title={product ? lv.dish.editTitle : lv.dish.newTitle}
        onClose={onClose}
        action={{ label: lv.common.save, onClick: save }}
      >
        {!product ? <p className="secondary small center">{lv.dish.intro}</p> : null}

        <div className="group">
          <TextRow
            label={lv.dish.name}
            value={name}
            onChange={setName}
            placeholder={lv.dish.namePlaceholder}
            autoFocus={!product}
          />
        </div>
        {nameError ? <Note>{nameError}</Note> : null}

        <h2 className="group-header">{lv.dish.ingredients}</h2>
        {lines.length > 0 ? (
          <ul className="group list">
            {lines.map((line, i) => {
              const p = byId.get(line.productId)
              const missing = products !== undefined && (!p || !p.confirmed || p.carbsPer100 === null)
              return (
                <li key={line.key} className="item">
                  <div className="row">
                    <span className="grow product-name">{p?.name ?? line.name}</span>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        setLines((current) => current.filter((l) => l.key !== line.key))
                        setConfirmed(false)
                      }}
                    >
                      {lv.dish.remove}
                    </button>
                  </div>
                  {missing ? <p className="item-note secondary">{lv.dish.missingIngredient}</p> : null}
                  <TextRow
                    label={lv.dish.amount}
                    value={line.amountText}
                    onChange={edit((value: string) =>
                      setLines((current) => current.map((l) => (l.key === line.key ? { ...l, amountText: value } : l))),
                    )}
                    suffix={p?.unit ?? 'g'}
                    inputMode="decimal"
                    autoFocus={attempted ? false : i === lines.length - 1 && line.amountText === ''}
                  />
                </li>
              )
            })}
          </ul>
        ) : null}
        <button type="button" className="button secondary-button" onClick={() => setPicking(true)}>
          {lv.dish.addIngredient}
        </button>
        <div className="spacer" />

        <div className="group">
          <TextRow
            label={lv.dish.cookedWeight}
            value={cookedText}
            onChange={edit(setCookedText)}
            suffix="g"
            inputMode="decimal"
          />
        </div>
        <Note>{lv.dish.cookedHint}</Note>

        <div className="group pad" aria-live="polite">
          {result.ok && carbsPer100 !== null ? (
            <>
              <p className="strong">{lv.dish.result(formatNumber(carbsPer100, 2))}</p>
              <p className="secondary small">{lv.dish.resultTotal(formatNumber(result.totalCarbs, 1))}</p>
            </>
          ) : (
            <p className="secondary">{problemText()}</p>
          )}
        </div>
        {stale ? <Note>{lv.dish.staleNote}</Note> : null}

        <div className="group">
          <Switch label={lv.dish.confirm} checked={confirmed && result.ok} disabled={!result.ok} onChange={setConfirmed} />
        </div>
        <Note>{result.ok ? lv.dish.confirmHint : lv.dish.confirmNeeds}</Note>

        <div className="group">
          <Switch label={lv.dish.favourite} checked={favourite} onChange={setFavourite} />
          <Switch label={lv.dish.atHome} checked={atHome} onChange={setAtHome} />
        </div>

        {product ? (
          <div className="group">
            <button type="button" className="row-button danger-text" onClick={() => setAskDelete(true)}>
              {lv.dish.delete}
            </button>
          </div>
        ) : null}
      </Sheet>

      {picking ? (
        <FoodPicker
          // A dish is made of products, not of other dishes.
          products={(products ?? []).filter((p) => !p.recipe && p.id !== product?.id)}
          alreadyAdded={new Set(lines.map((l) => l.productId))}
          onPick={addIngredient}
          onClose={() => setPicking(false)}
        />
      ) : null}

      {askDelete && product ? (
        <ConfirmDialog
          title={lv.dish.deleteTitle}
          message={lv.dish.deleteBody(product.name)}
          confirmLabel={lv.common.delete}
          onCancel={() => setAskDelete(false)}
          onConfirm={async () => {
            await deleteProduct(product.id)
            onClose()
          }}
        />
      ) : null}
    </>
  )
}
