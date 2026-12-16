import { useState } from 'react'
import { parseCarbsPer100, parseKcalPer100 } from '../core/parse'
import { deleteProduct, saveProduct } from '../db/db'
import type { FoodState, Product, Unit } from '../db/models'
import { fieldError, formatNumber, lv } from '../i18n/lv'
import type { LabelReading } from '../ocr/readLabel'
import type { OffProduct } from '../services/openFoodFacts'
import { CameraIcon, Note, Segmented, Switch, TextRow } from '../ui/Controls'
import { ConfirmDialog, Sheet } from '../ui/Sheet'
import { LabelPhoto } from './LabelPhoto'

const text = (value: number | null) => (value === null ? '' : formatNumber(value, 3))

/**
 * Add, edit or check a product.
 * - `product === null`: a new product typed in by hand.
 * - `isDraft`: a product that is not saved yet (scanned or typed after a scan). It is shown
 *   as a "check" screen, with the Open Food Facts value (`off`) beside the editable fields.
 * `onSaved` receives the product that was written to the pantry.
 */
export function ProductForm({
  product,
  onClose,
  onSaved,
  isDraft = false,
  off = null,
}: {
  product: Product | null
  onClose: () => void
  onSaved?: (product: Product) => void
  isDraft?: boolean
  off?: OffProduct | null
}) {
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
  const [imageBroken, setImageBroken] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [choices, setChoices] = useState<number[] | null>(null)
  const [photoNote, setPhotoNote] = useState('')

  const isExisting = product !== null && !isDraft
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

  // The photo only pre-fills. Nothing is confirmed, and the picture itself is never stored.
  const applyReading = (reading: LabelReading, picture: string) => {
    setPhotoOpen(false)
    setPreview(picture)
    setConfirmed(false)
    if (reading.unit) setUnit(reading.unit)
    if (reading.carbsPer100 !== null) setCarbsText(formatNumber(reading.carbsPer100, 3))
    if (reading.kcalPer100 !== null) setKcalText(formatNumber(reading.kcalPer100, 3))
    setChoices(reading.carbsChoices)
    const notes: string[] = []
    if (reading.problem) notes.push(lv.label.problems[reading.problem])
    else if (reading.unit === null) notes.push(lv.label.unitUnknown)
    else if (!reading.carbsChoices) notes.push(lv.label.filled)
    setPhotoNote(notes.join(' '))
  }

  const save = async () => {
    setAttempted(true)
    if (name.trim() === '' || carbsError || kcalError) return

    const now = Date.now()
    const isConfirmed = confirmed && carbsValue !== null
    const saved: Product = {
      id: product?.id ?? crypto.randomUUID(),
      name: name.trim(),
      unit,
      state,
      carbsPer100: carbsValue,
      kcalPer100: kcal && kcal.ok ? kcal.value : null,
      confirmed: isConfirmed,
      confirmedAt: isConfirmed ? (isExisting && product?.confirmed ? product.confirmedAt : now) : null,
      favourite,
      atHome,
      barcode: product?.barcode ?? null,
      imageUrl: product?.imageUrl ?? null,
      source: preview && (product?.source ?? 'manual') === 'manual' ? 'label-photo' : (product?.source ?? 'manual'),
      createdAt: product?.createdAt ?? now,
      updatedAt: now,
    }
    await saveProduct(saved)
    onSaved?.(saved)
    onClose()
  }

  const title = isDraft ? lv.productForm.checkTitle : product ? lv.productForm.editTitle : lv.productForm.newTitle

  return (
    <>
      <Sheet title={title} onClose={onClose} action={{ label: lv.common.save, onClick: save }}>
        {product?.imageUrl && !imageBroken ? (
          <img
            className="product-photo"
            src={product.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImageBroken(true)}
          />
        ) : null}

        {isDraft && off ? (
          <>
            <div className="group pad source-box">
              <p className="strong">
                {off.carbsPer100 === null
                  ? lv.productForm.offNoCarbs
                  : lv.productForm.offValue(formatNumber(off.carbsPer100, 2), off.unit)}
              </p>
              {off.needsLabelCheck ? <p className="secondary">{lv.productForm.labelCheck}</p> : null}
              <p className="secondary small">{lv.productForm.offUnitHint}</p>
            </div>
          </>
        ) : null}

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

        {preview ? (
          <>
            <img className="label-preview" src={preview} alt={lv.label.photoCaption} />
            <p className="secondary small center">{lv.label.photoCaption}</p>
          </>
        ) : null}
        <div className="group">
          <button type="button" className="row-button row-button-full" onClick={() => setPhotoOpen(true)}>
            <CameraIcon /> {lv.label.button}
          </button>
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
        {choices ? (
          <div className="group pad">
            <p className="secondary">{lv.label.chooseCarbs}</p>
            <div className="chips-row">
              {choices.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="chip"
                  aria-pressed={carbsValue === value}
                  onClick={() => changeCarbs(formatNumber(value, 3))}
                >
                  {lv.label.choiceLabel(formatNumber(value, 3))}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {photoNote ? <Note>{photoNote}</Note> : null}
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

        {isExisting ? (
          <div className="group">
            <button type="button" className="row-button danger-text" onClick={() => setAskDelete(true)}>
              {lv.productForm.delete}
            </button>
          </div>
        ) : null}

        {product?.source === 'openfoodfacts' ? <Note>{lv.credits.short}</Note> : null}
      </Sheet>

      {photoOpen ? <LabelPhoto onResult={applyReading} onClose={() => setPhotoOpen(false)} /> : null}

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
