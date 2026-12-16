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

export async function readLabelFromCanvas(canvas: HTMLCanvasElement): Promise<LabelReading> {
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  const prepared = prepareForOcr(pixels.data, canvas.width, canvas.height)
  return readLabel(prepared, await getEngine())
}
