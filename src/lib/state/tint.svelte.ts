// Color of the app: the one chosen in the settings, or that of the title whose page is open.
import { onDestroy } from 'svelte'
import { app } from './app.svelte'
import { COLORS, smallest, tintOf, type Tint } from '$lib/utils/tint'

const WIDTH = 32 // px: enough to know the colors, and quick to read
const HEIGHT = 18

/** Undefined when the site does not let its pictures be read. */
async function readTint(src: string): Promise<Tint | undefined> {
  const picture = new Image()
  picture.crossOrigin = 'anonymous'
  picture.src = smallest(src)
  try {
    await picture.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT })
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.drawImage(picture, 0, 0, WIDTH, HEIGHT)
    return tintOf(context.getImageData(0, 0, WIDTH, HEIGHT).data)
  } catch {
    return undefined
  }
}

type Picture = () => string | undefined
let pictures = $state.raw<Picture[]>([])

/** Called by what shows the picture of a title behind its page, for as long as it is there. */
export function tintFrom(picture: Picture) {
  pictures = [...pictures, picture]
  onDestroy(() => (pictures = pictures.filter((p) => p !== picture)))
}

/** Read by `.tinted` in app.css. */
function apply(tint: Tint | undefined) {
  const { classList, style } = document.documentElement
  classList.toggle('tinted', !!tint)
  if (!tint) return
  style.setProperty('--tint-hue', String(tint.hue))
  style.setProperty('--tint-strength', String(tint.strength))
  style.setProperty('--tint-light', String(tint.light ?? 1))
}

export function followTint() {
  const shown = $derived(app.prefs.plain ? undefined : pictures.at(-1)?.())
  $effect(() => {
    const chosen = COLORS[app.prefs.color ?? 'night']
    if (!shown) return apply(chosen)
    let stale = false
    readTint(shown).then((tint) => stale || apply(tint ?? chosen))
    return () => void (stale = true)
  })
}
