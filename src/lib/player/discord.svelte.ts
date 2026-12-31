import { t } from '$lib/i18n'
import { episodeTag } from '$lib/i18n/format'
import { platform, showOnDiscord } from '$lib/platform'
import { app } from '$lib/state/app.svelte'
import { radio } from '$lib/state/listening.svelte'
import { GUEST } from '$lib/utils/profiles'
import { clock } from '$lib/utils/time'
import type { Meta, Station, Video } from '$lib/types'
import { player } from './engine.svelte'
import { browsing, listening, startOf, watching } from './presence'

// Without a progress, Discord counts the time by itself: since the app was opened, so that it never starts over.
const OPENED = Date.now()
export const JOKES = [
  t('Has been searching for longer than the movie lasts'),
  t('The popcorn is already cold'),
  t('Reads every synopsis, picks none'),
  t('Will end up watching the same one again'),
  t('One last trailer, then it is decided. Promise.'),
]

/** The episode, below the title. */
export const episodeLine = (video: Video) => (video.episode ? [episodeTag(video), video.name].filter(Boolean).join(' · ') : '')

const allowed = () => platform.discord && !!app.prefs.discord && app.profile !== GUEST
const playing = () => app.stack.at(-1)?.page === 'player'

/** Outside of the player: looking for something to watch, unless a radio plays. */
export function tellDiscordBrowsing() {
  const now = $derived(!allowed() ? 'nothing' : playing() ? 'playing' : radio.open ? 'radio' : 'browsing') // radio: tellDiscordRadio
  $effect(() => {
    if (now === 'nothing') showOnDiscord(null)
    else if (now === 'browsing') showOnDiscord(browsing(t('Looking for a movie'), JOKES[Math.floor(Math.random() * JOKES.length)], OPENED))
  })
}

/** During playback: the title, and how far it is. */
export function tellDiscord(meta: () => Meta, video: () => Video) {
  let started = 0
  let shown = ''

  $effect(() => {
    // Not known yet, or about to change.
    if (!allowed() || !playing() || !player.dur || player.buffering) return
    const line = [episodeLine(video())]
    if (player.paused) line.unshift(t('Paused at {pos} of {dur}', { pos: clock(player.pos), dur: clock(player.dur) }))
    else started = startOf(started, player.pos, Date.now())
    const times = player.paused ? { start: OPENED } : { start: Math.round(started), end: Math.round(started + player.dur * 1000) }
    const next = watching(meta(), line.filter(Boolean).join(' · '), times)
    const text = JSON.stringify(next)
    if (text === shown) return
    shown = text
    showOnDiscord(next)
  })
}

/** On a radio: the song and the station, nothing while it is stopped. `since`: when it started, in ms. */
export function tellDiscordRadio(station: () => Station, song: () => string, on: () => boolean, since: () => number) {
  $effect(() => {
    if (allowed()) showOnDiscord(on() ? listening(station(), song(), since()) : null)
  })
}
