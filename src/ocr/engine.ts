/**
 * Thin wrapper around Tesseract.js, so the rest of the OCR code does not depend on it.
 * The engine, the worker and the language data are all served by the app itself
 * (public/tesseract), so reading works offline and photos never leave the phone.
 */

import type { ImageLike } from 'tesseract.js'
import type { Gray } from './prepare'
import type { Box, OcrWord } from './labelParser'
import { cropForReading } from './prepare'

/** Whatever the host can hand to Tesseract: a PNG buffer in tests, a canvas or blob in the browser. */
export type EncodedImage = ImageLike

export interface OcrEngine {
  /** Loose read of the whole table, only to learn where the words are. */
  words(image: Gray): Promise<OcrWord[]>
  /** Read one small cell, enlarged. `chars` limits what the engine may output (e.g. digits). */
  cell(image: Gray, box: Box, options?: { chars?: string; psm?: '6' | '7' | '8' }): Promise<string>
  close(): Promise<void>
}

export interface EngineOptions {
  /** Folder (URL or path) holding lav/eng/fra .traineddata.gz */
  langPath: string
  /** Browser only: URL of worker.min.js and the folder with the core files. */
  workerPath?: string
  corePath?: string
  encode: (image: Gray) => Promise<EncodedImage>
  onProgress?: (fraction: number) => void
}

/** Latvian, English and French, as in the brief. */
export const LANGUAGES = ['lav', 'eng', 'fra']

export async function createEngine(options: EngineOptions): Promise<OcrEngine> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(LANGUAGES, 1, {
    langPath: options.langPath,
    // Only pass these when set: an explicit `undefined` would replace the library's own default.
    ...(options.workerPath ? { workerPath: options.workerPath } : {}),
    ...(options.corePath ? { corePath: options.corePath } : {}),
    gzip: true,
    cacheMethod: 'none',
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'loading language traineddata' || m.status === 'loading tesseract core') {
        options.onProgress?.(m.progress)
      }
    },
  })

  return {
    async words(image) {
      await worker.setParameters({
        tessedit_pageseg_mode: '11' as never, // sparse text: find words wherever they are
        tessedit_char_whitelist: '',
        preserve_interword_spaces: '1',
        user_defined_dpi: '300', // canvases carry no resolution; without this the engine guesses (wrongly)
      })
      const { data } = await worker.recognize(await options.encode(image), {}, { blocks: true })
      const found: OcrWord[] = []
      for (const block of data.blocks ?? [])
        for (const paragraph of block.paragraphs)
          for (const line of paragraph.lines)
            for (const word of line.words) {
              found.push({ text: word.text, x0: word.bbox.x0, y0: word.bbox.y0, x1: word.bbox.x1, y1: word.bbox.y1 })
            }
      return found
    },

    async cell(image, box, cellOptions = {}) {
      await worker.setParameters({
        tessedit_pageseg_mode: (cellOptions.psm ?? '7') as never, // 7 = one line of text
        tessedit_char_whitelist: cellOptions.chars ?? '',
        preserve_interword_spaces: '1',
        user_defined_dpi: '300', // canvases carry no resolution; without this the engine guesses (wrongly)
      })
      const { data } = await worker.recognize(await options.encode(cropForReading(image, box)))
      return data.text
    },

    async close() {
      await worker.terminate()
    },
  }
}
