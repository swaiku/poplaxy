import { innerWidth } from 'svelte/reactivity/window'
import { phone, platform } from '$lib/platform'
import { app } from './app.svelte'

const NARROW = 860 // px, as in app.css

const docked = $derived(
  platform.touch || (!platform.slow && !phone && app.prefs.menu !== 'side' && (innerWidth.current ?? Infinity) <= NARROW),
)

export const layout = {
  /** The one of a phone, also in a narrow window: the menu at the bottom, and posters that do not open. */
  get docked() {
    return docked
  },
}
