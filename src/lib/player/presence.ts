// What Discord shows on the profile of the viewer, in the words of its API:
// https://discord.com/developers/docs/events/gateway-events#activity-object
import type { Meta, Station } from '$lib/types'
import { imdbId, picture } from '$lib/utils/protocol'

const LISTENING = 2
const WATCHING = 3
const SHOW_NAME = 0
const SHOW_DETAILS = 2 // the title next to the name in the lists, instead of "Poplaxy"
// Pinned to a tag: the picture is there whatever happens to the branches.
const LOGO = 'https://raw.githubusercontent.com/swaiku/poplaxy/v0.3.0/linux/icon.png'
const LONGEST = 128 // characters Discord takes
const LONGEST_ADDRESS = 256 // the same, for a picture
const DRIFT = 2000 // ms the position may be off before the progress is corrected

export interface Activity {
  type: number
  status_display_type: number
  details: string
  state?: string
  /** In ms. Without an end, Discord counts the time since the start. */
  timestamps: { start: number; end?: number }
  assets: { large_image: string; small_image?: string }
}

// Discord refuses a single character: the blank one, unlike a space, is not trimmed.
const fitting = (text: string) => text.slice(0, LONGEST).padEnd(2, 'ㅤ')

/** `line`: what is below the title. */
export function watching(meta: Meta, line: string, timestamps: Activity['timestamps']): Activity {
  const imdb = imdbId(meta)
  return {
    type: WATCHING,
    status_display_type: SHOW_DETAILS,
    details: fitting(meta.name),
    ...(line && { state: fitting(line) }),
    timestamps,
    // Never the poster of the addon: its address may hold a personal key.
    assets: imdb ? { large_image: picture('poster/small', imdb), small_image: LOGO } : { large_image: LOGO },
  }
}

/** The song and its station, or the station alone. `since`: when it started, in ms. */
export function listening({ name, logo }: Station, song: string, since: number): Activity {
  return {
    type: LISTENING,
    status_display_type: SHOW_DETAILS,
    details: fitting(song || name),
    ...(song && { state: fitting(name) }),
    timestamps: { start: since },
    assets: logo && logo.length <= LONGEST_ADDRESS ? { large_image: logo, small_image: LOGO } : { large_image: LOGO },
  }
}

/** `opened`: when the app was, in ms. */
export const browsing = (details: string, state: string, opened: number): Activity => ({
  type: WATCHING,
  status_display_type: SHOW_NAME,
  details,
  state,
  timestamps: { start: opened },
  assets: { large_image: LOGO },
})

/** The start stays the same as long as the video plays, and only moves after a pause or a jump. */
export function startOf(before: number, pos: number, now: number) {
  const start = now - pos * 1000
  return Math.abs(start - before) < DRIFT ? before : start
}
