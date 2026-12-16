// Checks the real label-reading code against real photos. Skipped unless LABEL_PHOTOS is set:
//   LABEL_PHOTOS="C:/path/to/photos" npx vitest run src/ocr/photos.test.ts
// The folder holds the photos, crops.json (the part the user would select) and expected.json
// (what is actually printed). Photos are never stored in this repository.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createEngine } from './engine'
import { prepareForOcr } from './prepare'
import { readLabel } from './readLabel'

const folder = process.env.LABEL_PHOTOS

describe.skipIf(!folder)('real label photos', () => {
  it('reads carbohydrate per 100 g/ml, and never a wrong number', async () => {
    const sharp = (await import('sharp')).default
    const crops = JSON.parse(fs.readFileSync(path.join(folder!, 'crops.json'), 'utf8'))
    const expected = JSON.parse(fs.readFileSync(path.join(folder!, 'expected.json'), 'utf8'))

    const engine = await createEngine({
      langPath: path.resolve('public/tesseract/lang'),
      encode: (g) =>
        sharp(Buffer.from(g.data), { raw: { width: g.width, height: g.height, channels: 1 } })
          .withMetadata({ density: 300 })
          .png()
          .toBuffer(),
    })

    const lines: string[] = []
    const wrong: string[] = []
    for (const [file, truth] of Object.entries<{ carbs: number; kcal: number; unit: string }>(expected)) {
      let image = sharp(path.join(folder!, file)).rotate()
      if (crops[file]) image = image.extract(crops[file])
      const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      const started = Date.now()
      const r = await readLabel(prepareForOcr(new Uint8ClampedArray(data), info.width, info.height, Number(process.env.WIDTH ?? 1600)), engine)
      const state =
        r.carbsPer100 === truth.carbs ? 'OK   ' : r.carbsPer100 === null ? (r.carbsChoices?.includes(truth.carbs) ? 'CHOOSE' : r.carbsChoices ? 'BADCHOICES' : 'empty') : 'WRONG'
      if (state === 'WRONG' || state === 'BADCHOICES') wrong.push(file)
      lines.push(
        `${state} ${file.padEnd(11)} carbs=${r.carbsPer100} choices=${JSON.stringify(r.carbsChoices)} (printed ${truth.carbs})  kcal=${r.kcalPer100} (printed ${truth.kcal})  ` +
          `unit=${r.unit} (printed ${truth.unit})  problem=${r.problem}  ${Date.now() - started} ms`,
      )
    }
    await engine.close()
    console.log('\n' + lines.join('\n'))
    expect(wrong).toEqual([]) // a wrong carbohydrate number is the failure that must never happen
  }, 300_000)
})
