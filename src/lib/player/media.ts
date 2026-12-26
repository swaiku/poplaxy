// What the media controls of the desktop show.
import type { Meta } from '$lib/types'
import { imdbId, picture } from '$lib/utils/protocol'

export interface Media {
  title: string
  /** Below the title. */
  line: string
  art: string
  /** There is a next episode. */
  next: boolean
}

/** `hidden`: for a guest, since the other apps of the session and the lock screen show it too. */
export function nowPlaying(meta: Meta, line: string, next: boolean, hidden: boolean): Media {
  if (hidden) return { title: 'Poplaxy', line: '', art: '', next }
  const imdb = imdbId(meta)
  // Never the poster of the addon: its address may hold a personal key.
  return { title: meta.name, line, art: imdb ? picture('poster/small', imdb) : '', next }
}
