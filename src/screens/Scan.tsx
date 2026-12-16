import { useState } from 'react'
import type { Product } from '../db/models'
import { formatNumber, lv } from '../i18n/lv'
import { ScanFlow } from './ScanFlow'

export function Scan({ onAddToMeal }: { onAddToMeal: (product: Product) => void }) {
  const [scanning, setScanning] = useState(false)
  const [result, setResult] = useState<Product | null>(null)

  return (
    <main className="screen">
      <h1 className="large-title">{lv.titles.scan}</h1>

      {result ? (
        <>
          <h2 className="group-header">{lv.scan.resultTitle}</h2>
          <div className="group">
            <div className="row">
              <span className="grow">
                <span className="product-name">{result.name}</span>
                <span className="secondary product-sub">
                  {lv.pantry.carbsPer(formatNumber(result.carbsPer100 ?? 0, 2), result.unit)}
                </span>
              </span>
            </div>
          </div>
          <button type="button" className="button" onClick={() => onAddToMeal(result)}>
            {lv.scan.addToMeal}
          </button>
          <div className="spacer" />
          <button type="button" className="button secondary-button" onClick={() => setScanning(true)}>
            {lv.scan.scanNext}
          </button>
        </>
      ) : (
        <>
          <div className="group pad">
            <p className="secondary">{lv.scan.intro}</p>
          </div>
          <button type="button" className="button" onClick={() => setScanning(true)}>
            {lv.scan.start}
          </button>
        </>
      )}

      {scanning ? (
        <ScanFlow
          onResult={(product) => {
            setResult(product)
            setScanning(false)
          }}
          onClose={() => setScanning(false)}
        />
      ) : null}
    </main>
  )
}
