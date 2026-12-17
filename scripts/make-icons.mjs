// Draws the app icons (a plate seen from above) into public/. Run: node scripts/make-icons.mjs
// The icons are committed, so this only needs running when the design changes.
import fs from 'node:fs'
import sharp from 'sharp'

const svg = (size, scale) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#0a7ea4"/>
  <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">
    <circle cx="32" cy="32" r="19" fill="none" stroke="#fff" stroke-width="4.5"/>
    <circle cx="32" cy="32" r="8" fill="#fff"/>
  </g>
</svg>`

fs.mkdirSync('public/icons', { recursive: true })
const outputs = [
  ['public/icons/icon-192.png', 192, 1],
  ['public/icons/icon-512.png', 512, 1],
  ['public/icons/icon-maskable-512.png', 512, 0.7], // keeps the plate inside the safe zone
  ['public/icons/apple-touch-icon.png', 180, 1],
]
for (const [file, size, scale] of outputs) {
  await sharp(Buffer.from(svg(size, scale))).png().toFile(file)
}
console.log('icons written')
