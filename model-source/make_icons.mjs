// Makes every app icon from the Blender renders. Dev tool only (nothing is added to the app).
//   mkdir a scratch folder, `npm i sharp` in it, then from the project root:
//   NODE_PATH=<scratch>/node_modules node model-source/make_icons.mjs
// Inputs : model-source/app-icon.png            (Blender render, full-bleed square, shirt ~70%)
//          model-source/app-icon-maskable.png   (same scene, camera further back for Android's safe zone)
//          public/favicon.svg                   (the K; its outline comes from model-source/k_path.py)
// Outputs: public/favicon.ico (16, 32, 48), public/apple-touch-icon.png (180, solid, no transparency),
//          public/icons/icon-192.png, icon-512.png, icon-maskable-512.png
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const sharp = require('sharp')

const solid = (input, size) =>
  sharp(input).resize(size, size, { kernel: 'lanczos3' }).flatten({ background: '#B8683A' }).removeAlpha().png({ compressionLevel: 9 }).toBuffer()

writeFileSync('public/apple-touch-icon.png', await solid('model-source/app-icon.png', 180))
writeFileSync('public/icons/icon-192.png', await solid('model-source/app-icon.png', 192))
writeFileSync('public/icons/icon-512.png', await solid('model-source/app-icon.png', 512))
writeFileSync('public/icons/icon-maskable-512.png', await solid('model-source/app-icon-maskable.png', 512))

// favicon.ico: PNG pictures inside an ICO file
const svg = readFileSync('public/favicon.svg')
const sizes = [16, 32, 48]
const pngs = await Promise.all(sizes.map(s =>
  sharp(svg, { density: (72 * s) / 64 }).resize(s, s).png({ compressionLevel: 9 }).toBuffer()))
const header = Buffer.alloc(6)
header.writeUInt16LE(1, 2) // type: icon
header.writeUInt16LE(sizes.length, 4)
let offset = 6 + 16 * sizes.length
const entries = pngs.map((png, i) => {
  const e = Buffer.alloc(16)
  e[0] = sizes[i]; e[1] = sizes[i]
  e.writeUInt16LE(1, 4) // planes
  e.writeUInt16LE(32, 6) // bits per pixel
  e.writeUInt32LE(png.length, 8)
  e.writeUInt32LE(offset, 12)
  offset += png.length
  return e
})
writeFileSync('public/favicon.ico', Buffer.concat([header, ...entries, ...pngs]))
console.log('icons written')
