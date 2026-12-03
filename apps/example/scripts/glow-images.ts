/**
 * Draws the glows of the backdrop into `src/assets/glow-*.png`: white, with
 * the blurred shape in the alpha channel. The shapes and blurs come from
 * `src/glow-geometry.ts`. Run: `bun apps/example/scripts/glow-images.ts`.
 */
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { BANDS, LIGHT_EXTENT, LIGHT_SIGMA, RING_EXTENT, RING_SIGMA, RING_SPREAD, bandGlow } from '../src/glow-geometry'

/** Samples per pixel on each axis, to find how much of the pixel a shape covers. */
const SAMPLES = 4

type Mask = { width: number; height: number; alpha: Float64Array }
type Shape = (x: number, y: number) => boolean

/** How much of each pixel the shape covers, on a grid that spans `halfWidth` and `halfHeight` around the center of the shape. */
function cover(width: number, height: number, halfWidth: number, halfHeight: number, inside: Shape): Mask {
  const at = (pixel: number, sample: number, pixels: number, half: number) =>
    ((pixel * SAMPLES + sample + 0.5) / (pixels * SAMPLES)) * 2 * half - half
  const alpha = new Float64Array(width * height)
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let hits = 0
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          if (inside(at(px, sx, width, halfWidth), at(py, sy, height, halfHeight))) hits++
        }
      }
      alpha[py * width + px] = hits / SAMPLES ** 2
    }
  }
  return { width, height, alpha }
}

/** A Gaussian blur with `sigma` in pixels, along the rows and then along the columns. Outside the mask is empty. */
function blur({ width, height, alpha }: Mask, sigma: number): Mask {
  const reach = Math.ceil(4 * sigma)
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma ** 2)))
  const total = weights.reduce((sum, weight) => sum + weight)
  // One pass over `lines` lines of `length` values; `step` goes to the next value of a line, `lineStep` to the next line.
  const pass = (source: Float64Array, length: number, step: number, lines: number, lineStep: number) => {
    const out = new Float64Array(source.length)
    for (let line = 0; line < lines; line++) {
      for (let i = 0; i < length; i++) {
        let sum = 0
        for (let k = Math.max(-reach, -i); k <= Math.min(reach, length - 1 - i); k++) {
          sum += weights[k + reach]! * source[line * lineStep + (i + k) * step]!
        }
        out[line * lineStep + i * step] = sum / total
      }
    }
    return out
  }
  return { width, height, alpha: pass(pass(alpha, width, 1, height, width), height, width, width, 1) }
}

function chunk(type: string, data: Uint8Array) {
  const bytes = new Uint8Array(12 + data.length)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, data.length)
  bytes.set(Buffer.from(type, 'latin1'), 4)
  bytes.set(data, 8)
  view.setUint32(8 + data.length, Bun.hash.crc32(bytes.subarray(4, 8 + data.length)))
  return bytes
}

/** An 8-bit gray and alpha PNG. Each row has the Sub filter: a byte holds the difference to the same byte of the pixel on its left. */
function png({ width, height, alpha }: Mask) {
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  header.set([8, 4, 0, 0, 0], 8)
  const stride = 1 + 2 * width
  const rows = new Uint8Array(height * stride)
  for (let y = 0; y < height; y++) {
    rows[y * stride] = 1
    let left = 0
    for (let x = 0; x < width; x++) {
      const value = Math.min(255, Math.max(0, Math.round(alpha[y * width + x]! * 255)))
      rows[y * stride + 1 + 2 * x] = x === 0 ? 255 : 0
      rows[y * stride + 2 + 2 * x] = (value - left) & 0xff
      left = value
    }
  }
  const signature = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', new Uint8Array())])
}

async function save(name: string, mask: Mask) {
  await Bun.write(join(import.meta.dir, '../src/assets', name), png(mask))
  console.log(`${name}: ${mask.width} x ${mask.height}`)
}

const disc = (radius: number): Shape => (x, y) => Math.hypot(x, y) <= radius

const light = 256
await save('glow-light.png', blur(cover(light, light, LIGHT_EXTENT, LIGHT_EXTENT, disc(1)), (LIGHT_SIGMA * light) / (2 * LIGHT_EXTENT)))

// Outside its circle a ring is the glow of a disc that is a little larger; inside it is
// the inset glow of a disc that is a little smaller.
const ring = 512
const ringSigma = (RING_SIGMA * ring) / (2 * RING_EXTENT)
const outer = blur(cover(ring, ring, RING_EXTENT, RING_EXTENT, disc(1 + RING_SPREAD)), ringSigma)
const inner = blur(cover(ring, ring, RING_EXTENT, RING_EXTENT, disc(1 - RING_SPREAD)), ringSigma)
const outside = cover(ring, ring, RING_EXTENT, RING_EXTENT, (x, y) => Math.hypot(x, y) >= 1)
await save('glow-ring.png', {
  width: ring,
  height: ring,
  alpha: outside.alpha.map((share, i) => share * outer.alpha[i]! + (1 - share) * (1 - inner.alpha[i]!)),
})

for (const [name, size] of Object.entries(BANDS)) {
  const band = bandGlow(size.width, size.height)
  const width = 512
  const height = Math.round((width * band.height) / band.width)
  const bar: Shape = (x, y) => {
    const dx = Math.abs(x) - (band.halfWidth - band.radius)
    const dy = Math.abs(y) - (band.halfHeight - band.radius)
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) <= band.radius
  }
  await save(`glow-band-${name}.png`, blur(cover(width, height, band.width / 2, band.height / 2, bar), (band.sigma * width) / band.width))
}
