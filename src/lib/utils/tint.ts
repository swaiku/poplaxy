import type { AppColor } from '$lib/types'

/** Color a picture gives to the app: `hue` in degrees of OKLCH, `strength` from 0 for a grey to 1. The rest is in app.css. */
export interface Tint {
  hue: number
  strength: number
  /** Of the background, from 0 for black to 1 for that of midnight blue, when missing. */
  light?: number
}

/** Those of the settings. Midnight blue is the one app.css starts with. */
export const COLORS: Record<AppColor, Tint | undefined> = {
  night: undefined,
  black: { hue: 270, strength: 0, light: 0 }, // the pixels of an OLED screen are off
  graphite: { hue: 270, strength: 0.15 },
  velvet: { hue: 18, strength: 0.8 }, // the seats of a movie theater
}

/** For an element with the class `tinted` (app.css). */
export const tintStyle = ({ hue, strength, light = 1 }: Tint) => `--tint-hue: ${hue}; --tint-strength: ${strength}; --tint-light: ${light}`

const HUES = 24 // slices of the circle
const VIVID = 0.06 // average OKLCH chroma from which a picture gives its full color
const OPAQUE = 128

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

/** `a` and `b` of OKLab, for a color of the screen between 0 and 255. */
function oklab(red: number, green: number, blue: number) {
  const [r, g, b] = [red, green, blue].map((v) => linear(v / 255))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

/** The hue seen the most, from the RGBA pixels of a picture. An average of them all would be a grey. */
export function tintOf(pixels: ArrayLike<number>): Tint | undefined {
  const slices = Array.from({ length: HUES }, () => ({ a: 0, b: 0, chroma: 0 }))
  let count = 0
  let total = 0
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < OPAQUE) continue
    const [a, b] = oklab(pixels[i], pixels[i + 1], pixels[i + 2])
    const chroma = Math.hypot(a, b)
    const slice = slices[Math.floor((Math.atan2(b, a) / (2 * Math.PI) + 1) * HUES) % HUES]
    slice.a += a
    slice.b += b
    slice.chroma += chroma
    total += chroma
    count++
  }
  if (!count) return
  // With its neighbors: a color between two slices would lose to a smaller one.
  const around = slices.map((slice, i) => [slices.at(i - 1)!, slice, slices[(i + 1) % HUES]])
  const weight = (group: typeof slices) => group.reduce((sum, x) => sum + x.chroma, 0)
  const best = around.reduce((most, group) => (weight(group) > weight(most) ? group : most))
  const [a, b] = [best.reduce((sum, x) => sum + x.a, 0), best.reduce((sum, x) => sum + x.b, 0)]
  return {
    hue: Math.round((Math.atan2(b, a) * 180) / Math.PI + 360) % 360,
    strength: Math.round(Math.min(1, total / count / VIVID) * 100) / 100,
  }
}

/** The same picture in its smallest size, where the site has one: its colors are enough.
 *  `images.metahub.space` does not always let its pictures be read, `live` does. */
export const smallest = (src: string) =>
  src.replace(/images(\.metahub\.space\/background)\/medium\//, 'live$1/small/').replace(/(tmdb\.org\/t\/p)\/w\d+\//, '$1/w300/')
