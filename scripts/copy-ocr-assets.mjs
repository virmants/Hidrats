// Copies the OCR engine and language data out of node_modules into public/tesseract/,
// so the app serves them itself (no download from a third party, works offline).
// Runs automatically before `dev` and `build`. The copied files are not committed.
import fs from 'node:fs'
import path from 'node:path'

const out = path.resolve('public/tesseract')
const lang = path.join(out, 'lang')
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(lang, { recursive: true })

// "best_int": the most accurate Tesseract models in a small integer format.
for (const code of ['eng', 'lav', 'fra']) {
  fs.copyFileSync(
    path.resolve(`node_modules/@tesseract.js-data/${code}/4.0.0_best_int/${code}.traineddata.gz`),
    path.join(lang, `${code}.traineddata.gz`),
  )
}

// Only the LSTM builds are needed, because the best_int models are LSTM-only. In the browser
// tesseract.js loads the "<name>.wasm.js" files (engine and WebAssembly in one file).
// The phone picks one of three builds depending on its WebAssembly support.
const core = path.resolve('node_modules/tesseract.js-core')
for (const name of fs.readdirSync(core)) {
  if (/^tesseract-core.*lstm\.wasm\.js$/.test(name)) {
    fs.copyFileSync(path.join(core, name), path.join(out, name))
  }
}

// The worker script that runs the engine off the main thread.
fs.copyFileSync(
  path.resolve('node_modules/tesseract.js/dist/worker.min.js'),
  path.join(out, 'worker.min.js'),
)
console.log('OCR assets copied to public/tesseract')
