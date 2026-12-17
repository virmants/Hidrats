import { useState } from 'react'
import { parseTarget } from '../core/parse'
import { removeTarget, setTarget } from '../db/db'
import { MEAL_TYPES, type MealType } from '../db/models'
import { useTargets } from '../db/hooks'
import { fieldError, formatNumber, lv } from '../i18n/lv'
import { Note, TextRow } from '../ui/Controls'
import { ConfirmDialog, Sheet } from '../ui/Sheet'
import { DataTools } from './DataTools'

function TargetSheet({
  mealType,
  current,
  onClose,
}: {
  mealType: MealType
  current: number | undefined
  onClose: () => void
}) {
  const [text, setText] = useState(current === undefined ? '' : formatNumber(current, 2))
  const [attempted, setAttempted] = useState(false)
  const [confirming, setConfirming] = useState<'save' | 'remove' | null>(null)

  const mealName = lv.mealTypes[mealType]
  const parsed = parseTarget(text)
  const error = !parsed.ok && (attempted || text.trim() !== '') ? fieldError('target', parsed.reason) : null

  const askSave = () => {
    setAttempted(true)
    if (parsed.ok) setConfirming('save')
  }

  return (
    <>
      <Sheet
        title={lv.settings.editTargetTitle(mealName)}
        onClose={onClose}
        action={{ label: lv.common.save, onClick: askSave }}
      >
        <div className="group">
          <TextRow
            label={lv.settings.targetField}
            value={text}
            onChange={setText}
            suffix={lv.settings.targetSuffix}
            inputMode="decimal"
            autoFocus
          />
        </div>
        {error ? <Note>{error}</Note> : <Note>{lv.settings.targetsFooter}</Note>}

        {current !== undefined ? (
          <div className="group">
            <button type="button" className="row-button danger-text" onClick={() => setConfirming('remove')}>
              {lv.settings.remove}
            </button>
          </div>
        ) : null}
      </Sheet>

      {confirming === 'save' && parsed.ok ? (
        <ConfirmDialog
          title={lv.settings.confirmTitle}
          message={
            current === undefined
              ? lv.settings.confirmFirst(mealName, formatNumber(parsed.value, 2))
              : lv.settings.confirmChange(mealName, formatNumber(current, 2), formatNumber(parsed.value, 2))
          }
          onCancel={() => setConfirming(null)}
          onConfirm={async () => {
            await setTarget(mealType, parsed.value)
            onClose()
          }}
        />
      ) : null}

      {confirming === 'remove' ? (
        <ConfirmDialog
          title={lv.settings.removeTitle}
          message={lv.settings.removeBody(mealName)}
          confirmLabel={lv.settings.remove}
          onCancel={() => setConfirming(null)}
          onConfirm={async () => {
            await removeTarget(mealType)
            onClose()
          }}
        />
      ) : null}
    </>
  )
}

export function Settings() {
  const targets = useTargets()
  const [editing, setEditing] = useState<MealType | null>(null)

  return (
    <main className="screen">
      <h1 className="large-title">{lv.titles.settings}</h1>

      <h2 className="group-header">{lv.settings.targetsTitle}</h2>
      <ul className="group list">
        {MEAL_TYPES.map((mealType) => {
          const value = targets?.[mealType]
          return (
            <li key={mealType}>
              <button type="button" className="row row-button-full" onClick={() => setEditing(mealType)}>
                <span className="grow">{lv.mealTypes[mealType]}</span>
                <span className="secondary">
                  {value === undefined ? lv.settings.notSet : lv.settings.targetValue(formatNumber(value, 2))}
                </span>
                <span className="chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <Note>{lv.settings.targetsFooter}</Note>

      <DataTools />

      <h2 className="group-header">{lv.credits.title}</h2>
      <div className="group pad">
        <p className="secondary small">{lv.credits.body}</p>
        <p className="small">
          <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">
            {lv.credits.link}
          </a>
        </p>
      </div>

      {editing ? (
        <TargetSheet
          key={editing}
          mealType={editing}
          current={targets?.[editing]}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </main>
  )
}
