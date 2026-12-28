// The radio being played. It goes on from page to page until it is closed.
// Live has no position: instead of a pause, it stops, and starts again from the present.
import { untrack } from 'svelte'
import { t } from '$lib/i18n'
import { platform } from '$lib/platform'
import { player, send } from '$lib/player/engine.svelte'
import type { Station } from '$lib/types'
import { minutesLeft, neighbour, retryDelay, songOf } from '$lib/utils/radio'
import { timer } from '$lib/utils/timer'
import { app, setPref, toast } from './app.svelte'
import { countPlay } from './radio.svelte'

// ms
const STALLED = 20_000 // without sound before asking for the station again
const STEADY = 30_000 // of sound before a new cut counts as the first one
const TICK = 1000

let station = $state.raw<Station>()
let list: Station[] = $state.raw([])
let open = $state(false)
let started = $state(false)
let retrying = $state(false)
let since = $state(0) // ms
let muted = $state(false)
let sleepFor = $state(0) // minutes
let sleepAt = $state(0) // ms, 0 without a timer
let now = $state(0) // ms
let asleep = $state(false)
let small = $state(false)

let heard = false // it did work: worth asking again
let tries = 0
const retry = timer()

// The system can pause too: another app takes the sound, or the TV goes to its home screen.
const on = $derived(started && (retrying || !player.paused))
const live = $derived(on && !retrying && !player.buffering)
const song = $derived(live && station ? songOf(player.song, station.name) : '')

function load() {
  retrying = false
  if (!station) return
  send('load', { url: station.url, title: station.name, start: 0, headers: {}, volume: muted ? 0 : app.prefs.volume, levels: true })
}
function start() {
  if (!station) return
  retry.clear()
  started = true
  heard = false
  tries = 0
  since = Date.now()
  load()
  countPlay(station)
}
function stop() {
  retry.clear()
  started = retrying = false
  send('stop', null)
}

// A live stream only ends when the connection is lost.
function cut() {
  // Paused by the system, then cut for lack of a listener. mpv also pauses at the end.
  if (player.paused && !player.ended) return stop()
  const delay = heard ? retryDelay(tries++) : undefined
  if (delay === undefined) {
    toast(
      heard
        ? t('The station was lost. Check the connection, or pick another one.')
        : t('This station does not answer. Try again, or pick another one.'),
    )
    return stop()
  }
  send('stop', null)
  retrying = true
  // Without this, the sound would come back over the home screen of the TV.
  retry.start(() => (platform.background || !document.hidden ? load() : stop()), delay)
}

export const radio = {
  /** The last one opened. */
  get station() {
    return station
  },
  /** There is one, playing or not. */
  get open() {
    return open
  },
  /** Playing, or trying to. */
  get on() {
    return on
  },
  /** Heard right now. */
  get live() {
    return live
  },
  get status() {
    return live ? t('Live') : !on ? t('Stopped') : heard ? t('Reconnecting…') : t('Connecting…')
  },
  get song() {
    return song
  },
  /** When it started, in ms. */
  get since() {
    return since
  },
  /** There are others to go to. */
  get several() {
    return list.length > 1
  },
  get muted() {
    return muted
  },
  /** Minutes before the sleep timer stops it, 0 without a timer. */
  get sleepIn() {
    return sleepAt && minutesLeft(sleepAt, now)
  },
  /** Length of the sleep timer, in minutes, 0 without one. */
  get sleepFor() {
    return sleepFor
  },
  set sleepFor(minutes) {
    sleepFor = minutes
    now = Date.now()
    sleepAt = minutes && now + minutes * 60_000
  },
  /** Left alone, the screen went dark (Ambient.svelte). */
  get asleep() {
    return asleep
  },
  set asleep(value) {
    asleep = value
  },
  /** The app is only a small window over the others (Small.svelte). */
  get small() {
    return small
  },
  set small(value) {
    small = value
    asleep = false
  },
  /** `from`: the stations it was picked from, kept as they are: removing a favorite must not change what comes next. */
  play(next: Station, from: Station[] = []) {
    const same = on && station?.id === next.id
    station = $state.snapshot(next)
    list = $state.snapshot(from)
    open = true
    if (!same) start()
  },
  start: () => on || start(),
  stop,
  toggle: () => (on ? stop() : start()),
  zap(step: 1 | -1) {
    if (!station || list.length < 2) return
    station = neighbour(list, station.id, step)
    start()
  },
  close() {
    if (!open) return
    stop()
    open = asleep = false
    sleepFor = sleepAt = 0
  },
  volume(value: number) {
    muted = false
    setPref('volume', value)
    send('volume', value)
  },
  mute() {
    muted = !muted
    send('volume', muted ? 0 : app.prefs.volume)
  },
}

/** Brings the station back when it is cut, and stops it when the timer ends. For as long as a radio is open. */
export function followRadio() {
  $effect(() => {
    if (started && !retrying && (player.error || player.ended)) untrack(cut)
  })
  // A lost network often says nothing: the sound just stops coming.
  $effect(() => {
    if (!on || live || retrying) return
    const waiting = setTimeout(() => heard && cut(), STALLED)
    return () => clearTimeout(waiting)
  })
  $effect(() => {
    if (!live) return
    heard = true
    const steady = setTimeout(() => (tries = 0), STEADY)
    return () => clearTimeout(steady)
  })
  $effect(() => {
    if (!sleepAt) return
    // The time is read again each time: the computer may have slept in between.
    const ticking = setInterval(() => {
      now = Date.now()
      if (now < sleepAt) return
      sleepFor = sleepAt = 0
      stop()
    }, TICK)
    return () => clearInterval(ticking)
  })
}
