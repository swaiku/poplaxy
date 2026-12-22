// State shared by the whole app, kept in localStorage.
import type { Addon, PageName, Prefs, ProgressEntry, StackEntry } from '$lib/types'

// Page opened on a phone from the TV's QR code: it shows and edits the TV's settings, nothing is kept here.
export const phone = new URLSearchParams(location.hash.slice(1)).get('tv')
// Some Android browsers add their own `window.android`: the page would take itself for the TV.
if (phone) Reflect.set(window, 'android', undefined)

function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}

export const save = (key: string, value: unknown) => {
  if (!phone) localStorage.setItem(key, JSON.stringify(value))
}

const SUBTITLES = 'https://opensubtitles-v3.strem.io'
const TRAILERS = 'https://trailers.example' // trailers as direct links (Apple TV, Rotten Tomatoes, IMDb…)
const DEFAULTS = ['https://v3-cinemeta.strem.io', './libre', SUBTITLES, TRAILERS]

interface AppState {
  addons: Addon[]
  progress: ProgressEntry[]
  searches: string[]
  stack: StackEntry[]
  toast: string
  prefs: Prefs
  started: boolean
  ready: boolean
  /** Phone: null while waiting, then whether the TV answers. */
  linked: boolean | null
  /** Phone: the TV's settings have been received. */
  known: boolean
}

const first: PageName = phone ? 'settings' : 'home'

export const app: AppState = $state({
  addons: load<Addon[] | null>('addons', null) ?? DEFAULTS.map((base) => ({ base, manifest: null })),
  progress: load('progress', []),
  searches: load('searches', []),
  stack: [{ page: first, props: {} }],
  toast: '',
  prefs: { skip: true, sounds: true, volume: 100, sub: null, audio: [], ...load<Partial<Prefs>>('prefs', {}) },
  started: false,
  ready: false,
  linked: null,
  known: false,
})

// First start: wait for every manifest, otherwise the rows change order under the focus.
app.ready = app.addons.every((a) => a.manifest || a.off || a.base === SUBTITLES || a.base === TRAILERS)

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  app.prefs[key] = value
  save('prefs', app.prefs)
  tell('setPref', key, value)
}

let timer: ReturnType<typeof setTimeout> | undefined
export function toast(message: string) {
  app.toast = message
  clearTimeout(timer)
  timer = setTimeout(() => (app.toast = ''), 5000)
}

/* --- Settings from a phone --- */

// One command at a time, in order; only the last answer counts, otherwise a slider would jump back under the finger.
let queue = Promise.resolve()
let sent = 0
export function tell(...command: unknown[]) {
  if (!phone) return
  const n = ++sent
  queue = queue.then(async () => {
    try {
      const r = await fetch('./settings', {
        method: 'POST',
        headers: { 'X-Code': phone },
        body: JSON.stringify(command),
        signal: AbortSignal.timeout(8000),
      })
      const state = r.ok && (await r.json())
      app.linked = !!state
      if (state && n === sent) Object.assign(app, state, { known: true })
    } catch {
      app.linked = false
    }
    // Wi-Fi waking up, TV asleep: try again on our own.
    if (!app.linked && n === sent) setTimeout(() => n === sent && tell('read'), 3000)
  })
}

/* --- Data written by older versions --- */

// Before the priority list, a single audio language was kept.
if (!phone && !Array.isArray(app.prefs.audio)) setPref('audio', app.prefs.audio ? [app.prefs.audio] : [])

// Installed before these addons existed: added once, they can be removed afterwards.
for (const [pref, base] of [
  ['subtitlesAdded', SUBTITLES],
  ['trailersAdded', TRAILERS],
] as const) {
  if (phone || app.prefs[pref]) continue
  if (!app.addons.some((a) => a.base === base)) app.addons.push({ base, manifest: null })
  setPref(pref, true)
}
