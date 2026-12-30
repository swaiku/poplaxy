// What the media controls of the desktop show.
import type { Meta, PlayerState, Station } from '$lib/types'
import { imdbId, picture } from '$lib/utils/protocol'
import { hueOf } from '$lib/utils/radio'

export interface Media {
  title: string
  /** Below the title. */
  line: string
  art: string
  /** Another one for a wide card, on a phone. */
  wide?: string
  /** Color of a station, in degrees. */
  hue?: number
  /** There is a next episode. */
  next: boolean
  /** Radio: it has no length, and stops instead of pausing. */
  live?: 'playing' | 'stopped'
  /** On a TV rather than here, where the engine knows nothing about it. */
  away?: Pick<PlayerState, 'pos' | 'dur' | 'paused' | 'buffering'>
}

/** `hidden`: for a guest, since the other apps of the session and the lock screen show it too. */
export function nowPlaying(meta: Meta, line: string, next: boolean, hidden: boolean): Media {
  if (hidden) return { title: 'Poplaxy', line: '', art: '', next }
  const imdb = imdbId(meta)
  // Never the poster of the addon: its address may hold a personal key.
  const [art, wide] = ['poster/small', 'background/medium'].map((kind) => (imdb ? picture(kind, imdb) : ''))
  return { title: meta.name, line, art, wide, next }
}

/** The song and its station, or the station alone. `several`: there are others to go to. */
export function radioPlaying(station: Station, song: string, on: boolean, several: boolean, hidden: boolean): Media {
  const live = on ? 'playing' : 'stopped'
  if (hidden) return { title: 'Poplaxy', line: '', art: '', next: several, live }
  return { title: song || station.name, line: song && station.name, art: station.logo ?? '', hue: hueOf(station.name), next: several, live }
}
