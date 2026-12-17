import { useMemo, useState } from 'react'
import { toSavedItems } from '../core/savedMeal'
import type { MealFood } from '../core/calc'
import { evaluateDraft, type MealDraft } from '../core/draft'
import { parseAmount } from '../core/parse'
import { newId, saveMeal } from '../db/db'
import { useProducts, useTargets } from '../db/hooks'
import { MEAL_TYPES, type Product } from '../db/models'
import { fieldError, formatNumber, lv } from '../i18n/lv'
import { Note, Segmented, TextRow } from '../ui/Controls'
import { Sheet } from '../ui/Sheet'
import { FoodPicker } from './FoodPicker'
import type { MealState } from './mealState'

export function MealBuilder({
  state,
  onChange,
  onOpenSettings,
}: {
  state: MealState
  onChange: (next: MealState) => void
  onOpenSettings: () => void
}) {
  const products = useProducts()
  const targets = useTargets()
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [mealName, setMealName] = useState('')
  const [savedName, setSavedName] = useState<string | null>(null)
  // The food just added gets its amount field focused, because an amount is what comes next.
  const [focusKey, setFocusKey] = useState<string | null>(null)

  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products])
  const foods = useMemo(() => {
    const map = new Map<string, MealFood>()
    for (const p of products ?? []) map.set(p.id, { carbsPer100: p.carbsPer100, confirmed: p.confirmed })
    return map
  }, [products])

  const { mealType, draft } = state
  const target = targets?.[mealType] ?? null
  const evaluation = evaluateDraft(draft, foods, target)
  const setDraft = (next: MealDraft) => {
    setSavedName(null)
    onChange({ mealType, draft: next })
  }

  const saveCurrent = async () => {
    const name = mealName.trim()
    if (name === '') return
    const now = Date.now()
    await saveMeal({
      id: newId(),
      name,
      mealType,
      items: toSavedItems(draft, (id) => byId.get(id)?.name ?? ''),
      createdAt: now,
      updatedAt: now,
    })
    setSavedName(name)
    setSaving(false)
  }

  const addFood = (product: Product) => {
    const key = newId()
    setFocusKey(key)
    setDraft({ ...draft, items: [...draft.items, { key, productId: product.id, amountText: '' }] })
    setPicking(false)
  }
  const removeItem = (key: string) =>
    setDraft({
      items: draft.items.filter((i) => i.key !== key),
      fillerKey: draft.fillerKey === key ? null : draft.fillerKey,
    })
  const setAmount = (key: string, amountText: string) =>
    setDraft({ ...draft, items: draft.items.map((i) => (i.key === key ? { ...i, amountText } : i)) })
  const toggleFiller = (key: string) =>
    setDraft({ ...draft, fillerKey: draft.fillerKey === key ? null : key })

  const unitOf = (productId: string) => byId.get(productId)?.unit ?? 'g'

  return (
    <main className="screen">
      <h1 className="large-title">{lv.titles.meal}</h1>

      <Segmented
        label={lv.titles.meal}
        value={mealType}
        onChange={(value) => onChange({ mealType: value, draft })}
        options={MEAL_TYPES.map((value) => ({ value, label: lv.mealTypes[value] }))}
      />
      <div className="spacer" />

      {targets === undefined ? null : target === null ? (
        <div className="group pad">
          <p className="strong">{lv.meal.noTarget}</p>
          <p className="secondary">{lv.meal.noTargetHint}</p>
          <div className="spacer" />
          <button type="button" className="button" onClick={onOpenSettings}>
            {lv.meal.openSettings}
          </button>
        </div>
      ) : (
        <>
          <div className="group">
            <div className="row">
              <span className="grow">{lv.meal.target}</span>
              <span className="strong">
                {formatNumber(target, 2)} {lv.meal.carbsUnit}
              </span>
            </div>
          </div>

          <h2 className="group-header">{lv.meal.foods}</h2>
          {draft.items.length > 0 ? (
            <ul className="group list">
              {draft.items.map((item) => {
                const product = byId.get(item.productId)
                const isFiller = draft.fillerKey === item.key
                const unit = unitOf(item.productId)
                const parsed = parseAmount(item.amountText)
                const amountError =
                  !isFiller && item.amountText.trim() !== '' && !parsed.ok
                    ? fieldError('amount', parsed.reason)
                    : null
                const cannotFill = product?.carbsPer100 === 0
                const unusable = evaluation.kind === 'unusable' && evaluation.keys.includes(item.key)
                return (
                  <li key={item.key} className="item">
                    <div className="row">
                      <span className="grow">
                        <span className="product-name">{product?.name ?? '—'}</span>
                        {product && product.state !== 'as-sold' ? (
                          <span className="secondary product-sub">{lv.foodStates[product.state]}</span>
                        ) : null}
                      </span>
                      <button type="button" className="text-button" onClick={() => removeItem(item.key)}>
                        {lv.meal.remove}
                      </button>
                    </div>

                    {unusable ? <p className="item-note secondary">{lv.meal.needsCheck}</p> : null}

                    {isFiller ? (
                      <p className="item-note secondary">{lv.meal.fillRestActive}</p>
                    ) : (
                      <TextRow
                        label={lv.meal.amount}
                        value={item.amountText}
                        onChange={(v) => setAmount(item.key, v)}
                        suffix={unit}
                        inputMode="decimal"
                        autoFocus={item.key === focusKey}
                      />
                    )}
                    {amountError ? <p className="item-note secondary">{amountError}</p> : null}

                    <div className="item-actions">
                      <button
                        type="button"
                        className="chip"
                        aria-pressed={isFiller}
                        disabled={cannotFill}
                        onClick={() => toggleFiller(item.key)}
                      >
                        {lv.meal.fillRest}
                      </button>
                      {cannotFill ? <span className="secondary small">{lv.meal.cannotFill}</span> : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : null}

          <button type="button" className="button secondary-button" onClick={() => setPicking(true)}>
            {lv.meal.addFood}
          </button>
          <div className="spacer" />

          {evaluation.kind === 'ok' ? (
            <>
              <h2 className="group-header">{lv.meal.weigh}</h2>
              <ul className="group list">
                {evaluation.lines.map((line) => {
                  const item = draft.items.find((i) => i.key === line.key)!
                  const product = byId.get(item.productId)!
                  return (
                    <li key={line.key} className="row">
                      <span className="grow">
                        <span className="product-name">{product.name}</span>
                        <span className="secondary product-sub">
                          {lv.meal.carbsOfFood(formatNumber(line.carbs, 1))}
                        </span>
                      </span>
                      <span className="big-amount">
                        {formatNumber(line.amount, 1)} {product.unit}
                      </span>
                    </li>
                  )
                })}
                <li className="row total-row">
                  <span className="grow">{lv.meal.total}</span>
                  <span className="strong">
                    {lv.meal.totalCarbs(formatNumber(evaluation.display.totalCarbs, 1))}
                  </span>
                </li>
              </ul>
              <Note>
                {evaluation.display.differenceFromTarget === 0
                  ? lv.meal.onTarget
                  : evaluation.display.differenceFromTarget > 0
                    ? lv.meal.above(formatNumber(evaluation.display.differenceFromTarget, 1))
                    : lv.meal.below(formatNumber(-evaluation.display.differenceFromTarget, 1))}
              </Note>
            </>
          ) : (
            <div className="group pad" aria-live="polite">
              <p className="secondary">
                {evaluation.kind === 'empty'
                  ? lv.meal.empty
                  : evaluation.kind === 'unusable'
                    ? lv.meal.needsCheck
                    : evaluation.kind === 'incomplete'
                      ? lv.meal.needAmounts
                      : evaluation.kind === 'filler-without-carbs'
                        ? lv.meal.cannotFill
                        : evaluation.kind === 'over-target'
                          ? lv.meal.overTarget(formatNumber(evaluation.excess, 1))
                          : ''}
              </p>
            </div>
          )}

          {evaluation.kind === 'ok' ? (
            <>
              <button
                type="button"
                className="button secondary-button"
                onClick={() => {
                  setMealName('')
                  setSaving(true)
                }}
              >
                {lv.meal.save}
              </button>
              {savedName ? <Note>{lv.meal.saved(savedName)}</Note> : null}
            </>
          ) : null}

          {draft.items.length > 0 ? (
            <button
              type="button"
              className="text-button center-block"
              onClick={() => onChange({ mealType, draft: { items: [], fillerKey: null } })}
            >
              {lv.meal.clear}
            </button>
          ) : null}
        </>
      )}

      {saving ? (
        <Sheet
          title={lv.meal.saveTitle}
          onClose={() => setSaving(false)}
          action={{ label: lv.common.save, onClick: saveCurrent, disabled: mealName.trim() === '' }}
        >
          <div className="group">
            <TextRow
              label={lv.meal.saveName}
              value={mealName}
              onChange={setMealName}
              placeholder={lv.meal.saveNamePlaceholder}
              autoFocus
            />
          </div>
          <Note>{lv.meal.saveHint}</Note>
        </Sheet>
      ) : null}

      {picking ? (
        <FoodPicker
          products={products ?? []}
          alreadyAdded={new Set(draft.items.map((i) => i.productId))}
          onPick={addFood}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </main>
  )
}
