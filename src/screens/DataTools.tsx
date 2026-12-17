import { useEffect, useMemo, useState } from 'react'
import {
  buildBackup,
  buildShare,
  importIsEmpty,
  parseBundle,
  planImport,
  type ImportPlan,
  type ParsedBundle,
} from '../core/exchange'
import { isUsable } from '../core/calc'
import { applyImport, readEverything, restoreBackup } from '../db/db'
import { useProducts, useSavedMeals } from '../db/hooks'
import { lv } from '../i18n/lv'
import { sendJsonFile, todayStamp } from '../services/files'
import { isPersisted, lastBackupTime, rememberBackup } from '../services/storage'
import { Note, Switch } from '../ui/Controls'
import { ConfirmDialog, Sheet } from '../ui/Sheet'

type Parsed = Extract<ParsedBundle, { ok: true }>

const readFile = async (file: File): Promise<ParsedBundle | 'unreadable'> => {
  try {
    return parseBundle(await file.text())
  } catch {
    return 'unreadable'
  }
}

const dateText = (time: number) => new Date(time).toLocaleDateString('lv-LV')

/** Choose what to send to another family phone. */
function ShareSheet({ onClose, onDone }: { onClose: () => void; onDone: (message: string) => void }) {
  const products = useProducts()
  const meals = useSavedMeals()
  const shareable = useMemo(() => (products ?? []).filter(isUsable), [products])
  const [chosenProducts, setChosenProducts] = useState<Set<string> | null>(null)
  const [chosenMeals, setChosenMeals] = useState<Set<string> | null>(null)

  // Everything is selected at first; the adult removes what should not be sent.
  const pickedProducts = chosenProducts ?? new Set(shareable.map((p) => p.id))
  const pickedMeals = chosenMeals ?? new Set((meals ?? []).map((m) => m.id))
  const toggle = (set: Set<string>, id: string, on: boolean) => {
    const next = new Set(set)
    if (on) next.add(id)
    else next.delete(id)
    return next
  }
  const nothing = pickedProducts.size + pickedMeals.size === 0

  const send = async () => {
    const bundle = buildShare(products ?? [], meals ?? [], pickedProducts, pickedMeals)
    const result = await sendJsonFile(`hidrats-${todayStamp()}.json`, JSON.stringify(bundle))
    if (result === 'cancelled') return
    onDone(result === 'shared' ? lv.data.sharedDone : lv.data.downloadedDone)
    onClose()
  }

  return (
    <Sheet title={lv.data.shareSheetTitle} onClose={onClose} action={{ label: lv.data.shareButton, onClick: send, disabled: nothing }}>
      {shareable.length + (meals?.length ?? 0) === 0 ? (
        <p className="secondary center">{lv.data.shareNone}</p>
      ) : (
        <>
          <div className="row-buttons">
            <button type="button" className="button secondary-button" onClick={() => { setChosenProducts(new Set(shareable.map((p) => p.id))); setChosenMeals(new Set((meals ?? []).map((m) => m.id))) }}>
              {lv.data.shareAll}
            </button>
            <button type="button" className="button secondary-button" onClick={() => { setChosenProducts(new Set()); setChosenMeals(new Set()) }}>
              {lv.data.shareClear}
            </button>
          </div>

          {(meals?.length ?? 0) > 0 ? (
            <>
              <h2 className="group-header">{lv.data.shareMeals}</h2>
              <div className="group">
                {meals!.map((m) => (
                  <Switch key={m.id} label={m.name} checked={pickedMeals.has(m.id)} onChange={(on) => setChosenMeals(toggle(pickedMeals, m.id, on))} />
                ))}
              </div>
              <Note>{lv.data.shareNeeds}</Note>
            </>
          ) : null}

          {shareable.length > 0 ? (
            <>
              <h2 className="group-header">{lv.data.shareProducts}</h2>
              <div className="group">
                {shareable.map((p) => (
                  <Switch key={p.id} label={p.name} checked={pickedProducts.has(p.id)} onChange={(on) => setChosenProducts(toggle(pickedProducts, p.id, on))} />
                ))}
              </div>
            </>
          ) : null}
        </>
      )}
    </Sheet>
  )
}

function InstallGuide({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title={lv.install.title} onClose={onClose}>
      <p className="secondary">{lv.install.why}</p>
      <h2 className="group-header">{lv.install.ios}</h2>
      <ol className="group pad steps">
        {lv.install.iosSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <h2 className="group-header">{lv.install.android}</h2>
      <ol className="group pad steps">
        {lv.install.androidSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <Note>{lv.install.firstTime}</Note>
    </Sheet>
  )
}

const Chevron = () => (
  <span className="chevron" aria-hidden="true">
    ›
  </span>
)

/** Sharing with other family phones, backup and restore, and installing the app. */
export function DataTools() {
  const [sharing, setSharing] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [importPlan, setImportPlan] = useState<{ plan: ImportPlan; skipped: number } | null>(null)
  const [restorePlan, setRestorePlan] = useState<Parsed | null>(null)
  const [lastBackup, setLastBackup] = useState<number | null>(() => lastBackupTime())
  const [persisted, setPersisted] = useState<boolean | null>(null)

  useEffect(() => {
    isPersisted().then(setPersisted)
  }, [])

  const products = useProducts()
  const meals = useSavedMeals()

  const chooseFile = async (file: File | undefined, purpose: 'import' | 'restore') => {
    if (!file) return
    setMessage(null)
    const parsed = await readFile(file)
    if (parsed === 'unreadable') return setMessage(lv.data.errors.unreadable)
    if (!parsed.ok) return setMessage(lv.data.errors[parsed.problem])
    if (purpose === 'import') {
      if (parsed.bundle.kind === 'backup') return setMessage(lv.data.errors['wrong-kind-backup'])
      const plan = planImport(parsed.bundle, { products: products ?? [], savedMeals: meals ?? [] })
      if (importIsEmpty(plan)) {
        return setMessage([lv.data.nothingNew, parsed.skipped ? lv.data.skipped(parsed.skipped) : ''].join(' ').trim())
      }
      setImportPlan({ plan, skipped: parsed.skipped })
    } else {
      if (parsed.bundle.kind === 'share') return setMessage(lv.data.errors['wrong-kind-share'])
      setRestorePlan(parsed)
    }
  }

  const backup = async () => {
    setMessage(null)
    const all = await readEverything()
    const bundle = buildBackup(all.products, all.savedMeals, all.targets)
    const result = await sendJsonFile(`hidrats-rezerves-kopija-${todayStamp()}.json`, JSON.stringify(bundle))
    if (result === 'cancelled') return
    rememberBackup()
    setLastBackup(lastBackupTime())
    setMessage(result === 'shared' ? lv.data.sharedDone : lv.data.downloadedDone)
  }

  const fileRow = (label: string, purpose: 'import' | 'restore') => (
    <li>
      <label className="row row-button-full">
        <span className="grow">{label}</span>
        <Chevron />
        <input
          type="file"
          accept=".json,application/json"
          hidden
          aria-label={label}
          onChange={(e) => {
            chooseFile(e.target.files?.[0], purpose)
            e.target.value = '' // the same file can be chosen again
          }}
        />
      </label>
    </li>
  )

  return (
    <>
      <h2 className="group-header">{lv.data.shareTitle}</h2>
      <ul className="group list">
        <li>
          <button type="button" className="row row-button-full" onClick={() => setSharing(true)}>
            <span className="grow">{lv.data.shareRow}</span>
            <Chevron />
          </button>
        </li>
        {fileRow(lv.data.importRow, 'import')}
      </ul>
      <Note>{lv.data.shareFooter}</Note>

      <h2 className="group-header">{lv.data.backupTitle}</h2>
      <ul className="group list">
        <li>
          <button type="button" className="row row-button-full" onClick={backup}>
            <span className="grow">{lv.data.backupRow}</span>
            <Chevron />
          </button>
        </li>
        {fileRow(lv.data.restoreRow, 'restore')}
      </ul>
      <Note>
        {lv.data.backupFooter} {lastBackup ? lv.data.lastBackup(dateText(lastBackup)) : lv.data.noBackup}{' '}
        {persisted === true ? lv.data.persisted : persisted === false ? lv.data.notPersisted : ''}
      </Note>
      {message ? (
        <p className="secondary center" role="status">
          {message}
        </p>
      ) : null}

      <ul className="group list">
        <li>
          <button type="button" className="row row-button-full" onClick={() => setInstalling(true)}>
            <span className="grow">{lv.install.row}</span>
            <Chevron />
          </button>
        </li>
      </ul>

      {sharing ? <ShareSheet onClose={() => setSharing(false)} onDone={setMessage} /> : null}
      {installing ? <InstallGuide onClose={() => setInstalling(false)} /> : null}

      {importPlan ? (
        <ConfirmDialog
          title={lv.data.importTitle}
          message={
            lv.data.importSummary(
              importPlan.plan.addProducts.length,
              importPlan.plan.updateProducts.length,
              importPlan.plan.addMeals.length + importPlan.plan.updateMeals.length,
              importPlan.plan.unchanged,
            ) + (importPlan.skipped ? ` ${lv.data.skipped(importPlan.skipped)}` : '')
          }
          confirmLabel={lv.data.importButton}
          onCancel={() => setImportPlan(null)}
          onConfirm={async () => {
            const { plan } = importPlan
            await applyImport(plan)
            setImportPlan(null)
            setMessage(
              lv.data.importDone(
                plan.addProducts.length + plan.updateProducts.length + plan.addMeals.length + plan.updateMeals.length,
              ),
            )
          }}
        />
      ) : null}

      {restorePlan ? (
        <ConfirmDialog
          title={lv.data.restoreTitle}
          message={lv.data.restoreBody(
            restorePlan.bundle.products.length,
            restorePlan.bundle.savedMeals.length,
            restorePlan.bundle.targets.length,
          )}
          confirmLabel={lv.data.restoreButton}
          onCancel={() => setRestorePlan(null)}
          onConfirm={async () => {
            await restoreBackup(restorePlan.bundle)
            setRestorePlan(null)
            setMessage(lv.data.restoreDone)
          }}
        />
      ) : null}
    </>
  )
}
