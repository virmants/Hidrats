import { useState } from 'react'
import { parseCarbsPer100, parseKcalPer100 } from '../core/parse'
import { deleteProduct, newId, saveProduct } from '../db/db'
import type { FoodState, Product, Unit } from '../db/models'
import { fieldError, formatNumber, lv } from '../i18n/lv'
import { Note, Segmented, Switch, TextRow } from '../ui/Controls'
import { ConfirmDialog, Sheet } from '../ui/Sheet'

const text = (value: number | null) => (value === null ? '' : formatNumber(value, 3))

/** Add or edit a product by hand. `product === null` means a new one. */
export function ProductForm({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const [name, setName] = useState(product?.name ?? '')
  const [unit, setUnit] = useState<Unit>(product?.unit ?? 'g')
  const [state, setState] = useState<FoodState>(product?.state ?? 'as-sold')
  const [carbsText, setCarbsText] = useState(text(product?.carbsPer100 ?? null))
  const [kcalText, setKcalText] = useState(text(product?.kcalPer100 ?? null))
  const [confirmed, setConfirmed] = useState(product?.confirmed ?? false)
  const [favourite, setFavourite] = useState(product?.favourite ?? false)
  const [atHome, setAtHome] = useState(product?.atHome ?? false)
  const [attempted, setAttempted] = useState(false)
  const [askDelete, setAskDelete] = useState(false)

  const carbs = carbsText.trim() === '' ? null : parseCarbsPer100(carbsText)
  const kcal = kcalText.trim() === '' ? null : parseKcalPer100(kcalText)
  const carbsValue = carbs && carbs.ok ? carbs.value : null
  const carbsError = carbs && !carbs.ok ? fieldError('carbsPer100', carbs.reason) : null
  const kcalError = kcal && !kcal.ok ? lv.productForm.kcalInvalid : null
  const nameError = attempted && name.trim() === '' ? lv.productForm.nameRequired : null

  // A changed value must be checked again by an adult.
  const changeCarbs = (value: string) => {
    setCarbsText(value)
    setConfirmed(false)
  }
  const changeUnit = (value: Unit) => {
    setUnit(value)
    setConfirmed(false)
  }

  const save = async () => {
    setAttempted(true)
    if (name.trim() === '' || carbsError || kcalError) return

    const now = Date.now()
    const isConfirmed = confirmed && carbsValue !== null
    await saveProduct({
      id: product?.id ?? newId(),
      name: name.trim(),
      unit,
      state,
      carbsPer100: carbsValue,
      kcalPer100: kcal && kcal.ok ? kcal.value : null,
      confirmed: isConfirmed,
      confirmedAt: isConfirmed ? (product?.confirmed ? product.confirmedAt : now) : null,
      favourite,
      atHome,
      barcode: product?.barcode ?? null,
      imageUrl: product?.imageUrl ?? null,
      source: product?.source ?? 'manual',
      createdAt: product?.createdAt ?? now,
      updatedAt: now,
    })
    onClose()
  }

  return (
    <>
      <Sheet
        title={product ? lv.productForm.editTitle : lv.productForm.newTitle}
        onClose={onClose}
        action={{ label: lv.common.save, onClick: save }}
      >
        <div className="group">
          <TextRow
            label={lv.productForm.name}
            value={name}
            onChange={setName}
            placeholder={lv.productForm.namePlaceholder}
            autoFocus={!product}
          />
        </div>
        {nameError ? <Note>{nameError}</Note> : null}

        <div className="group pad">
          <Segmented
            label={lv.productForm.unit}
            value={unit}
            onChange={changeUnit}
            options={[
              { value: 'g', label: lv.units.g },
              { value: 'ml', label: lv.units.ml },
            ]}
          />
          <div className="spacer" />
          <Segmented
            label={lv.productForm.state}
            value={state}
            onChange={setState}
            options={(['as-sold', 'dry', 'cooked'] as const).map((value) => ({
              value,
              label: lv.foodStates[value],
            }))}
          />
        </div>

        <div className="group">
          <TextRow
            label={lv.productForm.carbs}
            value={carbsText}
            onChange={changeCarbs}
            placeholder={lv.productForm.carbsPlaceholder}
            suffix={lv.productForm.carbsUnitSuffix(unit)}
            inputMode="decimal"
          />
          <TextRow
            label={lv.productForm.kcal}
            value={kcalText}
            onChange={setKcalText}
            suffix={lv.productForm.kcalSuffix(unit)}
            inputMode="decimal"
          />
        </div>
        <Note>{carbsError ?? kcalError ?? lv.productForm.carbsHint}</Note>

        <div className="group">
          <Switch
            label={lv.productForm.confirm}
            checked={confirmed && carbsValue !== null}
            disabled={carbsValue === null}
            onChange={setConfirmed}
          />
        </div>
        <Note>{carbsValue === null ? lv.productForm.confirmNeedsCarbs : lv.productForm.confirmHint}</Note>

        <div className="group">
          <Switch label={lv.productForm.favourite} checked={favourite} onChange={setFavourite} />
          <Switch label={lv.productForm.atHome} checked={atHome} onChange={setAtHome} />
        </div>

        {product ? (
          <div className="group">
            <button type="button" className="row-button danger-text" onClick={() => setAskDelete(true)}>
              {lv.productForm.delete}
            </button>
          </div>
        ) : null}
      </Sheet>

      {askDelete && product ? (
        <ConfirmDialog
          title={lv.productForm.deleteTitle}
          message={lv.productForm.deleteBody(product.name)}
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
