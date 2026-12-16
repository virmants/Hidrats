// Development tool: shows what offline OCR makes of a label photo. Not part of the app.
//   node scripts/ocr-probe.mjs <photo-folder> <file> [psm] [langs] [width]
// The photo folder is passed in on purpose: label photos must never be inside this repository.
// <photo-folder>/crops.json holds the crop rectangle (the part of the photo the user would select).
import { createWorker } from 'tesseract.js'
import sharp from 'sharp'
import path from 'node:path'
import fs from 'node:fs'
import { prepareForOcr } from '../src/ocr/prepare.ts'

const [, , folder, file, psmArg = '6', langs = 'lav+eng', widthArg = '1600'] = process.argv
const crops = JSON.parse(fs.readFileSync(path.join(folder, 'crops.json'), 'utf8'))
const langPath = path.resolve('public/tesseract/lang')

let image = sharp(path.join(folder, file)).rotate() // honour the phone's EXIF rotation
if (crops[file]) image = image.extract(crops[file])
const { data: rgba, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const prepared = prepareForOcr(new Uint8ClampedArray(rgba), info.width, info.height, Number(widthArg))
const png = await sharp(Buffer.from(prepared.data), { raw: { width: prepared.width, height: prepared.height, channels: 1 } })
  .png()
  .toBuffer()
if (process.env.SAVE) fs.writeFileSync(process.env.SAVE, png)

const worker = await createWorker(langs, 1, { langPath, gzip: true, cacheMethod: 'none' })
await worker.setParameters({ tessedit_pageseg_mode: psmArg, preserve_interword_spaces: '1' })
const { data } = await worker.recognize(png, {}, { blocks: true, text: true })
console.log(`--- ${file} ${info.width}x${info.height} psm=${psmArg} langs=${langs} width=${prepared.width} confidence=${data.confidence}`)
console.log(data.text)
if (process.env.WORDS) {
  for (const block of data.blocks ?? [])
    for (const para of block.paragraphs)
      for (const line of para.lines)
        console.log(`[y${line.bbox.y0}-${line.bbox.y1}] ` + line.words.map((w) => `${w.text}@${w.bbox.x0}`).join('  '))
}
await worker.terminate()
