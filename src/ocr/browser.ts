/**
 * Browser glue for label reading: loads the OCR engine from the app's own files
 * (public/tesseract, so it works offline and nothing is fetched from a third party),
 * and reads a cropped picture. Photos stay in memory and are never stored or sent.
 */

import { createEngine, type OcrEngine } from './engine'
import { prepareForOcr, type Gray } from './prepare'
import { readLabel, type LabelReading } from './readLabel'

let engine: Promise<OcrEngine> | null = null

const asset = (path: string) => new URL(`${import.meta.env.BASE_URL}tesseract/${path}`, document.baseURI).href

function grayToCanvas(image: Gray): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const pixels = new ImageData(image.width, image.height)
  for (let i = 0, p = 0; i < image.data.length; i++, p += 4) {
    pixels.data[p] = pixels.data[p + 1] = pixels.data[p + 2] = image.data[i]
    pixels.data[p + 3] = 255
  }
  canvas.getContext('2d')!.putImageData(pixels, 0, 0)
  return canvas
}

/** The engine is created once and reused: loading it takes a few seconds. */
function getEngine(): Promise<OcrEngine> {
  if (!engine) {
    engine = createEngine({
      langPath: asset('lang'),
      workerPath: asset('worker.min.js'),
      corePath: asset(''),
      encode: async (image) => grayToCanvas(image),
    })
    engine.catch(() => {
      engine = null // allow another try, for example after the connection is back
    })
  }
  return engine
}

/**
 * Reading is sensitive to the exact size of the picture: the same table can be unreadable at one
 * size and read slightly wrong at another. So the picture is read at different sizes, and a
 * number is only offered when two sizes agree on it. One lone reading is not trusted.
 */
const SIZES = [1600, 1200, 2000]
const TIME_BUDGET_MS = 25_000

const valuesOf = (r: LabelReading): number[] => (r.carbsPer100 !== null ? [r.carbsPer100] : (r.carbsChoices ?? []))

/** Combine two readings of the same table, or null when they do not agree on a carbohydrate value. */
function agree(a: LabelReading, b: LabelReading): LabelReading | null {
  const bValues = valuesOf(b)
  const shared = valuesOf(a).filter((v) => bValues.includes(v))
  if (shared.length === 0) return null
  const definite = a.carbsPer100 !== null || b.carbsPer100 !== null
  const units = [a.unit, b.unit].filter((u) => u !== null)
  return {
    unit: units.length > 0 && units.every((u) => u === units[0]) ? units[0] : null,
    carbsPer100: definite && shared.length === 1 ? shared[0] : null,
    carbsChoices: definite && shared.length === 1 ? null : shared,
    kcalPer100: a.kcalPer100 ?? b.kcalPer100,
    problem: null,
  }
}

export async function readLabelFromCanvas(canvas: HTMLCanvasElement): Promise<LabelReading> {
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  const engine = await getEngine()
  const readings: LabelReading[] = []
  const started = Date.now()
  for (const size of SIZES) {
    if (readings.length > 0 && Date.now() - started > TIME_BUDGET_MS) break // do not keep a slow phone busy for minutes
    readings.push(await readLabel(prepareForOcr(pixels.data, canvas.width, canvas.height, size), engine))
    const found = readings.filter((r) => valuesOf(r).length > 0)
    for (let x = 0; x < found.length; x++) {
      for (let y = x + 1; y < found.length; y++) {
        const agreed = agree(found[x], found[y])
        if (agreed) return agreed
      }
    }
  }
  // No two sizes agreed. Leave the fields empty and say what went wrong, most useful problem first.
  const problem =
    readings.find((r) => r.problem === 'carbs-unclear')?.problem ??
    readings.find((r) => r.problem)?.problem ??
    'carbs-unclear'
  const unit = readings.find((r) => r.unit)?.unit ?? null
  return { unit, carbsPer100: null, carbsChoices: null, kcalPer100: readings.find((r) => r.kcalPer100 !== null)?.kcalPer100 ?? null, problem }
}
