import { showMedia } from '$lib/platform'
import type { MediaAction } from '$lib/types'
import type { Media } from './media'

/** Media controls of the desktop, for as long as the player is open. `actions` take seconds, when they need a value; those left out do nothing. */
export function followDesktop(media: () => Media, actions: Partial<Record<MediaAction, (value: number) => void>>) {
  $effect(() => {
    showMedia(media())
  })
  $effect(() => {
    const own = (window.__media = (action: MediaAction, value: number) => actions[action]?.(value))
    return () => {
      if (window.__media !== own) return // a movie took over from the radio
      window.__media = undefined
      showMedia(null)
    }
  })
}
