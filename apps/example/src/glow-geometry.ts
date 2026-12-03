/**
 * The glows of the backdrop. Each is the CSS box shadow that NitroUI would draw:
 * a shape grown by the spread and blurred with a Gaussian of sigma = blur / 2.
 * `scripts/glow-images.ts` draws them into `assets/glow-*.png`, and `ui.tsx`
 * sizes the images from the same numbers. Run the script after a change here.
 */

/** The core of a light, in points. */
export const LIGHT_CORE = 24
/** A light is a disc of radius 1 blurred with this sigma. A light of glow g (90 to 170) is its core grown by g and blurred with sigma g / 2: 0.44 to 0.47 of its radius. */
export const LIGHT_SIGMA = 0.457
/** A ring is a circle of radius 1 that glows on both sides of its edge. On rings of radius 110 to 170 points, the blur is 0.14 of the diameter and the spread is 2 points. */
export const RING_SIGMA = 0.14
export const RING_SPREAD = 0.015

/** An image spans its shape and 4 sigma around it. */
export const LIGHT_EXTENT = 1 + 4 * LIGHT_SIGMA
export const RING_EXTENT = 1 + RING_SPREAD + 4 * RING_SIGMA

/** The bar of light that a band blurs, in points. */
const BAND_CORE = 24

/** The size of a band form. Each band has an image made for its size. */
export const BANDS = {
  wide: { width: 620, height: 150 },
  narrow: { width: 560, height: 110 },
} as const

/** The corner radius of a rounded box grown by `spread`, as CSS and NitroUI compute it. */
const spreadRadius = (radius: number, spread: number) =>
  radius + spread * (radius < spread ? 1 + (radius / spread - 1) ** 3 : 1)

/**
 * A band is the shadow of a bar of `BAND_CORE` points that runs from `blur` to
 * `blur` inside the form, with a blur of 0.4 of the form height and a spread of
 * 0.4 of the blur. Returns the bar as grown by the spread, and the image size.
 */
export function bandGlow(width: number, height: number) {
  const blur = 0.4 * height
  const sigma = blur / 2
  const spread = 0.4 * blur
  const halfWidth = (width - 2 * blur) / 2 + spread
  const halfHeight = BAND_CORE / 2 + spread
  return {
    sigma,
    halfWidth,
    halfHeight,
    radius: spreadRadius(BAND_CORE / 2, spread),
    width: 2 * (halfWidth + 4 * sigma),
    height: 2 * (halfHeight + 4 * sigma),
  }
}
