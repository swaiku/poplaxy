// State shared by the whole app, kept in localStorage.
import { locale, t } from '$lib/i18n'
import { phone, platform } from '$lib/platform'
import { DEFAULT_STYLE } from '$lib/player/subtitles'
import { DATA, freeColor, GUEST, keyOf, splitPrefs } from '$lib/utils/profiles'
import { timer } from '$lib/utils/timer'
import type { Addon, Meta, PageName, Prefs, Profile, ProgressEntry, ScreenCatalogs, StackEntry } from '$lib/types'

function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}

export const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))
/** What belongs to a person goes to the profile in use. */
export function save(key: string, value: unknown) {
  if (phone) return
  const isGuest = app.profile === GUEST
  if ((DATA as readonly string[]).includes(key)) return isGuest ? undefined : write(keyOf(key, app.profile), value)
  if (key !== 'prefs' || !app.profile) return write(key, value)
  const { own, device } = splitPrefs(value as Prefs)
  if (!isGuest) write(keyOf('prefs', app.profile), own)
  write('prefs', { ...splitPrefs(load<Partial<Prefs>>('prefs', {})).own, ...device })
}

export const CINEMETA = 'https://v3-cinemeta.strem.io'
const SUBTITLES = 'https://opensubtitles-v3.strem.io'
const TRAILERS = 'https://trailers.example' // trailers as direct links (Apple TV, Rotten Tomatoes, IMDb…)
/** Pages of the titles on Netflix, Prime Video…, in the country of the user. */
export const WATCHHUB = 'https://watchhub.strem.io'
/** Gives the anime their own pages. Follows the Anime tab (addons.svelte.ts). */
export const KITSU = 'https://anime-kitsu.strem.fun'
const LIBRE = './libre'
/** Catalog of the free movies: hidden and last until the user decides otherwise. */
export const LIBRE_KEY = `${LIBRE}|movie|libre`
const DEFAULTS = [CINEMETA, KITSU, WATCHHUB, SUBTITLES, TRAILERS, LIBRE]
// The rows do not depend on these: the first start does not wait for them.
const EXTRAS = [WATCHHUB, SUBTITLES, TRAILERS]

interface AppState {
  addons: Addon[]
  /** At least one. The first has an empty id, and keeps the data under its plain keys. */
  profiles: Profile[]
  /** Id of the one in use. */
  profile: string
  /** Ids of those who watch along: what is played counts for them too. */
  together: string[]
  progress: ProgressEntry[]
  /** Ids of the watched episodes and movies. */
  seen: string[]
  searches: string[]
  /** Titles to watch later, and those that were liked, the last added first. */
  watchlist: Meta[]
  liked: Meta[]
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

const DEFAULT_PREFS: Prefs = {
  ...{ skip: false, sounds: true, volume: 100, audio: [] },
  ...{ subMode: 'foreign', subs: [locale], subStyle: DEFAULT_STYLE },
  ...{ maxQuality: 0, version: 'dub', criteria: ['language', 'quality', 'addon'] },
  ...{ zoom: 1, blurUnseen: false, card: ['release'] },
  ...{ step: 10, fineStep: 3, autoNext: true, nextWait: 15, pauseHidden: false, surround: true, hwdec: true },
}
/** Everything saved for a person, with the settings of the device. A guest starts with those of the first one. */
export function personal(profile: string): Pick<AppState, (typeof DATA)[number] | 'prefs'> {
  const first = load<Partial<Prefs>>('prefs', {})
  const prefs = profile && profile !== GUEST ? { ...splitPrefs(first).device, ...load<Partial<Prefs>>(keyOf('prefs', profile), {}) } : first
  return {
    progress: load(keyOf('progress', profile), []),
    seen: load(keyOf('seen', profile), []),
    searches: load(keyOf('searches', profile), []),
    watchlist: load(keyOf('watchlist', profile), []),
    liked: load(keyOf('liked', profile), []),
    prefs: { ...DEFAULT_PREFS, ...prefs },
  }
}

const named = load<Profile[]>('profiles', [])
// Not saved until it is changed: its name follows the language.
const profiles = named.length ? named : [{ id: '', name: t('Profile {number}', { number: 1 }), color: freeColor([]) }]
/** Whether to ask who is watching at startup. Alone, only when it was turned on: a guest can also be picked from the menu. */
export const asksProfile = (prefs: Prefs, count: number) => prefs.askProfile ?? (platform.couch && count > 1)
const lastUsed = load('profile', '')
// A change of language reloads the page: a guest must not end up in the profile of someone else.
const profile = sessionStorage.getItem(GUEST) ? GUEST : profiles.some((p) => p.id === lastUsed) ? lastUsed : ''
const saved = personal(profile)

// Shown until it is finished; whoever used the app before it existed does not get it.
const welcome = phone ? 'done' : load('welcome', localStorage.getItem('addons') ? 'done' : 'pending')
if (!phone) write('welcome', welcome)

// Back to the settings after a change of language, which reloads the page.
const first: PageName =
  phone || sessionStorage.getItem('settings')
    ? 'settings'
    : welcome === 'pending'
      ? 'welcome'
      : asksProfile(saved.prefs, profiles.length)
        ? 'profiles'
        : 'home'

export const app: AppState = $state({
  addons: load<Addon[] | null>('addons', null) ?? DEFAULTS.map((base) => ({ base, manifest: null, off: base === LIBRE })),
  profiles,
  profile,
  together: [],
  ...saved,
  stack: [{ page: first, props: {} }],
  toast: '',
  started: false,
  ready: false,
  linked: null,
  known: false,
})

const watched = $derived(new Set(app.seen))
/** Id of an episode, of a movie, or of a series seen up to its last episode. */
export const hasSeen = (id: string) => watched.has(id)

// First start: wait for every manifest, otherwise the rows change order under the focus.
app.ready = app.addons.every((a) => a.manifest || a.off || EXTRAS.includes(a.base))

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  app.prefs[key] = value
  save('prefs', app.prefs)
  tell('setPref', key, value)
  // The texts are read once at startup. During a movie, the change waits for the next one.
  if (key === 'lang' && !phone && app.stack.at(-1)?.page !== 'player') {
    if (app.stack[0].page !== 'welcome') sessionStorage.setItem('settings', 'display')
    setTimeout(() => location.reload()) // after the answer to a phone
  }
}

const TOAST_SHOWN = 5000
const hiding = timer()
export function toast(message: string) {
  app.toast = message
  hiding.start(() => (app.toast = ''), TOAST_SHOWN)
}

/* --- Settings from a phone --- */

// One command at a time, in order; only the last answer counts, otherwise a slider would jump back under the finger.
const TV_TIMEOUT = 8000
const RETRY = 3000
let queue = Promise.resolve()
let sent = 0
export function tell(...command: unknown[]) {
  const code = phone
  if (!code) return
  const n = ++sent
  queue = queue.then(async () => {
    try {
      const r = await fetch('./settings', {
        method: 'POST',
        headers: { 'X-Code': code },
        body: JSON.stringify(command),
        signal: AbortSignal.timeout(TV_TIMEOUT),
      })
      const state = r.ok && (await r.json())
      app.linked = !!state
      if (state && n === sent) Object.assign(app, state, { known: true })
    } catch {
      app.linked = false
    }
    // Wi-Fi waking up, TV asleep: try again on our own.
    if (!app.linked && n === sent) setTimeout(() => n === sent && tell('read'), RETRY)
  })
}

/* --- Data written by older versions --- */

// Before the priority list, a single audio language was kept.
if (!phone && !Array.isArray(app.prefs.audio)) setPref('audio', app.prefs.audio ? [app.prefs.audio] : [])

// Before the display mode and the style, a single subtitle language (`no` for none) and a size were kept.
const old = app.prefs as Prefs & { sub?: string | null; subsize?: number }
if (!phone && (old.sub !== undefined || old.subsize !== undefined)) {
  if (old.sub === 'no') old.subMode = 'never'
  else if (old.sub) Object.assign(old, { subMode: 'always', subs: [old.sub] })
  if (old.subsize) old.subStyle = { ...old.subStyle, size: old.subsize }
  delete old.sub
  delete old.subsize
  save('prefs', app.prefs)
}

// Before the catalogs of each screen, only those of the home page could be chosen; the lists turned on were everywhere.
const flat = app.prefs as Prefs & ScreenCatalogs & { lists?: string[] }
if (!phone && !flat.screens && (flat.order || flat.hidden || flat.spotlight || flat.lists)) {
  const { order, hidden, spotlight, lists = [] } = flat
  const added = lists.map((id) => `list|${id}`)
  // The free movies were hidden by default: they are only added when that was undone.
  const home = { order, hidden, spotlight, added: hidden && !hidden.includes(LIBRE_KEY) ? [...added, LIBRE_KEY] : added }
  flat.screens = { home, ...(added.length ? { movie: { added }, series: { added } } : {}) }
  for (const key of ['order', 'hidden', 'spotlight', 'lists'] as const) delete flat[key]
  save('prefs', app.prefs)
}

// Installed before these addons existed: added once, they can be removed afterwards.
for (const [pref, base] of [
  ['subtitlesAdded', SUBTITLES],
  ['trailersAdded', TRAILERS],
  ['platformsAdded', WATCHHUB],
  ['kitsuAdded', KITSU],
] as const) {
  if (phone || app.prefs[pref]) continue
  const unwanted = base === KITSU && app.prefs.hiddenTabs?.includes('anime')
  if (!unwanted && !app.addons.some((a) => a.base === base)) app.addons.push({ base, manifest: null })
  setPref(pref, true)
}
