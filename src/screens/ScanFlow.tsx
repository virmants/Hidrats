import { useRef, useState } from 'react'
import { isUsable } from '../core/calc'
import { normaliseBarcode, type BarcodeFailure } from '../core/barcode'
import type { Product } from '../db/models'
import { lv } from '../i18n/lv'
import { blankProduct, resolveBarcode, type Resolution } from '../services/lookup'
import type { OffProduct } from '../services/openFoodFacts'
import { BarcodeScanner, type CameraProblem } from '../ui/BarcodeScanner'
import { TextRow } from '../ui/Controls'
import { Sheet } from '../ui/Sheet'
import { ProductForm } from './ProductForm'

type Stage =
  | { kind: 'scan' }
  | { kind: 'lookup' }
  | { kind: 'failed'; code: string; reason: 'not-found' | 'network' | 'busy' }
  | { kind: 'check'; product: Product; isDraft: boolean; off: OffProduct | null }

/**
 * Scan (or type) a barcode and end up with a product that is safe to use in a meal.
 *
 * - In the pantry and already checked: `onResult` straight away, nothing is looked up.
 * - In the pantry but not checked: the check screen opens so an adult can confirm it.
 * - Not in the pantry: looked up on Open Food Facts, then the check screen opens.
 * - Not found or no connection: the adult can type the details in.
 *
 * `onResult` is only ever called with a product that has a confirmed carb value.
 */
export function ScanFlow({
  onResult,
  onClose,
}: {
  onResult: (product: Product) => void
  onClose: () => void
}) {
  const [stage, setStage] = useState<Stage>({ kind: 'scan' })
  const [number, setNumber] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const busy = useRef(false)
  const saved = useRef<Product | null>(null)

  const finish = (product: Product) => {
    if (isUsable(product)) onResult(product)
    else onClose() // saved, but still waiting for an adult to check it
  }

  const lookUp = async (code: string) => {
    if (busy.current) return
    busy.current = true
    setMessage(null)
    setStage({ kind: 'lookup' })
    try {
      const found: Resolution = await resolveBarcode(code)
      if (found.kind === 'local') {
        if (isUsable(found.product)) finish(found.product)
        else setStage({ kind: 'check', product: found.product, isDraft: false, off: null })
      } else if (found.kind === 'remote') {
        setStage({ kind: 'check', product: found.product, isDraft: true, off: found.off })
      } else if (found.kind === 'not-found') {
        setStage({ kind: 'failed', code, reason: 'not-found' })
      } else {
        setStage({ kind: 'failed', code, reason: found.reason })
      }
    } finally {
      busy.current = false
    }
  }

  const barcodeMessage = (reason: BarcodeFailure) =>
    reason === 'empty' ? lv.scan.errors.empty : reason === 'bad-check' ? lv.scan.errors.badCheck : lv.scan.errors.invalid

  const fromCamera = (text: string, isUpcE: boolean) => {
    if (busy.current) return
    const parsed = normaliseBarcode(text, { isUpcE })
    if (parsed.ok) lookUp(parsed.code) // a misread (wrong check digit) is silently skipped
  }

  const fromTyping = () => {
    const parsed = normaliseBarcode(number)
    if (!parsed.ok) setMessage(barcodeMessage(parsed.reason))
    else lookUp(parsed.code)
  }

  const cameraProblem = (problem: CameraProblem) =>
    setMessage(
      problem === 'denied'
        ? lv.scan.camera.denied
        : problem === 'no-camera'
          ? lv.scan.camera.none
          : lv.scan.camera.failed,
    )

  if (stage.kind === 'check') {
    return (
      <ProductForm
        product={stage.product}
        isDraft={stage.isDraft}
        off={stage.off}
        onSaved={(product) => {
          saved.current = product
        }}
        onClose={() => {
          if (saved.current) finish(saved.current)
          else setStage({ kind: 'scan' })
        }}
      />
    )
  }

  return (
    <Sheet title={lv.scan.sheetTitle} onClose={onClose}>
      {stage.kind === 'scan' ? (
        <>
          <BarcodeScanner onDetected={fromCamera} onProblem={cameraProblem} />
          {message ? <p className="secondary center">{message}</p> : null}

          <h2 className="group-header">{lv.scan.orType}</h2>
          <div className="group">
            <TextRow
              label={lv.scan.numberLabel}
              value={number}
              onChange={(v) => {
                setNumber(v)
                setMessage(null)
              }}
              placeholder={lv.scan.numberPlaceholder}
              inputMode="numeric"
            />
          </div>
          <button type="button" className="button" onClick={fromTyping} disabled={number.trim() === ''}>
            {lv.scan.search}
          </button>
        </>
      ) : stage.kind === 'lookup' ? (
        <p className="center secondary" role="status">
          {lv.scan.lookingUp}
        </p>
      ) : (
        <div className="group pad">
          <p className="strong">
            {stage.reason === 'not-found'
              ? lv.scan.notFound.title
              : stage.reason === 'busy'
                ? lv.scan.busy.title
                : lv.scan.lookupError.title}
          </p>
          <p className="secondary">
            {stage.reason === 'not-found'
              ? lv.scan.notFound.body
              : stage.reason === 'busy'
                ? lv.scan.busy.body
                : lv.scan.lookupError.body}
          </p>
          <div className="spacer" />
          <button
            type="button"
            className="button"
            onClick={() => setStage({ kind: 'check', product: blankProduct(stage.code), isDraft: true, off: null })}
          >
            {lv.scan.enterManually}
          </button>
          <div className="spacer" />
          <button type="button" className="button secondary-button" onClick={() => setStage({ kind: 'scan' })}>
            {lv.scan.scanAgain}
          </button>
        </div>
      )}
    </Sheet>
  )
}
