// Derives web icons from the original artwork in assets/ using Chromium's
// canvas (no image dependency). Run: node frontend/scripts/generate-brand-assets.mjs
// Originals are never modified; outputs land in frontend/public/.
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const src = (f) => readFileSync(resolve(root, 'assets', f)).toString('base64')
const out = resolve(root, 'frontend/public')
mkdirSync(resolve(out, 'brand'), { recursive: true })

const inputs = {
  logoLight: src('logo-light.PNG'),
  logoDark: src('logo-dark.png'),
  iconLight: src('favicon-light.PNG'),
  iconDark: src('favicon-dark.png'),
}

const browser = await chromium.launch()
const page = await browser.newPage()
const result = await page.evaluate(async (inputs) => {
  const load = (b64) =>
    new Promise((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = rej
      i.src = 'data:image/png;base64,' + b64
    })
  const toCanvas = (img, w = img.width, h = img.height) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d')
    g.imageSmoothingQuality = 'high'
    g.drawImage(img, 0, 0, w, h)
    return c
  }
  const png = (c) => c.toDataURL('image/png').split(',')[1]
  // Removes the flat backdrop: alpha comes from the smoothed distance to the backdrop
  // relative to the strongest nearby ink, so dim and bright strokes both stay solid.
  // Edge pixels are un-mixed from the backdrop so no halo remains.
  const cutOut = (img, { dark, floor }) => {
    const c = toCanvas(img)
    const g = c.getContext('2d')
    const { width: w, height: h } = c
    const image = g.getImageData(0, 0, w, h)
    const d = image.data
    const bg = dark ? 0 : 255
    // Screen dark artwork against the dark card colour (#252525) so its near-black
    // strokes stay legible once the black backdrop is gone.
    const lift = (v) => (dark ? 255 - ((255 - v) * (255 - 0x25)) / 255 : v)
    const window = (src, r, fn) => {
      const pass = (from, step, limit, pos) => {
        const to = new Float32Array(w * h)
        for (let i = 0; i < w * h; i++) {
          const at = pos(i)
          const vals = []
          for (let o = -r; o <= r; o++) if (at + o >= 0 && at + o < limit) vals.push(from[i + o * step])
          to[i] = fn(vals)
        }
        return to
      }
      return pass(pass(src, 1, w, (i) => i % w), w, h, (i) => Math.floor(i / w))
    }
    const mean = (v) => v.reduce((x, y) => x + y, 0) / v.length
    const raw = new Float32Array(w * h)
    // Dark artwork has a bluish glow, so green separates ink best; light artwork uses red.
    for (let i = 0; i < w * h; i++) raw[i] = dark ? d[i * 4 + 1] : 255 - d[i * 4]
    const signal = window(raw, 1, mean)
    const peak = window(signal, 3, (v) => Math.max(...v))
    const alpha = signal.map((s, i) => {
      const hi = Math.max(floor * 1.6, peak[i] * 0.6)
      return Math.min(1, Math.max(0, (s - floor) / (hi - floor)))
    })
    // Drop isolated specks (grain, compression artefacts).
    const seen = new Uint8Array(w * h)
    for (let start = 0; start < w * h; start++) {
      if (seen[start] || alpha[start] === 0) continue
      const part = [start]
      seen[start] = 1
      for (let n = 0; n < part.length; n++) {
        const i = part[n]
        const x = i % w
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
          if (j >= 0 && j < w * h && !seen[j] && alpha[j] > 0) { seen[j] = 1; part.push(j) }
      }
      if (part.length < 400) for (const i of part) alpha[i] = 0
    }
    for (let i = 0; i < w * h; i++) {
      for (let k = 0; k < 3; k++)
        d[i * 4 + k] = alpha[i] ? lift(Math.min(255, Math.max(0, (d[i * 4 + k] - (1 - alpha[i]) * bg) / alpha[i]))) : 0
      d[i * 4 + 3] = Math.round(alpha[i] * 255)
    }
    g.putImageData(image, 0, 0)
    return c
  }
  // Trim to visible pixels plus a margin, keeping aspect ratio.
  const trim = (img, marginRatio) => {
    const { data } = img.getContext('2d').getImageData(0, 0, img.width, img.height)
    let x0 = img.width, y0 = img.height, x1 = 0, y1 = 0
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < img.width; x++)
        if (data[(y * img.width + x) * 4 + 3] > 8) {
          x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
        }
    const m = Math.round((x1 - x0) * marginRatio)
    const x = Math.max(0, x0 - m), y = Math.max(0, y0 - m)
    const w = Math.min(img.width, x1 + m) - x, h = Math.min(img.height, y1 + m) - y
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h)
    return c
  }
  const sq = (img, size) => toCanvas(img, size, size)

  const [logoLight, logoDark, iconLight, iconDark] = await Promise.all([
    load(inputs.logoLight), load(inputs.logoDark), load(inputs.iconLight), load(inputs.iconDark),
  ])
  const onLight = { dark: false, floor: 24 }
  const onDark = { dark: true, floor: 17 }
  const iconLightCut = cutOut(iconLight, onLight)
  const iconDarkCut = cutOut(iconDark, onDark)
  return {
    'brand/logo-light.png': png(trim(cutOut(logoLight, onLight), 0.02)),
    'brand/logo-dark.png': png(trim(cutOut(logoDark, onDark), 0.02)),
    'brand/icon-light.png': png(trim(iconLightCut, 0.03)),
    'brand/icon-dark.png': png(trim(iconDarkCut, 0.03)),
    'favicon-light.png': png(sq(iconLightCut, 96)),
    'favicon-dark.png': png(sq(iconDarkCut, 96)),
    'favicon-16.png': png(sq(iconLightCut, 16)),
    'favicon-32.png': png(sq(iconLightCut, 32)),
    'favicon-48.png': png(sq(iconLightCut, 48)),
    // Installed app icons stay opaque: iOS fills transparency with black.
    'apple-touch-icon.png': png(sq(iconDark, 180)),
    'pwa-192x192.png': png(sq(iconDark, 192)),
    'pwa-512x512.png': png(sq(iconDark, 512)),
  }
}, inputs)
await browser.close()

for (const [name, b64] of Object.entries(result)) if (!/favicon-(16|48)\.png/.test(name)) writeFileSync(resolve(out, name), Buffer.from(b64, 'base64'))

// PNG-embedded ICO (16/32/48), supported by all current browsers.
const frames = [16, 32, 48].map((s) => ({ s, buf: Buffer.from(result[`favicon-${s}.png`], 'base64') }))
const head = Buffer.alloc(6 + 16 * frames.length)
head.writeUInt16LE(1, 2)
head.writeUInt16LE(frames.length, 4)
let offset = head.length
frames.forEach((f, i) => {
  const o = 6 + i * 16
  head[o] = f.s; head[o + 1] = f.s
  head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6)
  head.writeUInt32LE(f.buf.length, o + 8); head.writeUInt32LE(offset, o + 12)
  offset += f.buf.length
})
writeFileSync(resolve(out, 'favicon.ico'), Buffer.concat([head, ...frames.map((f) => f.buf)]))
