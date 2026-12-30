// State shared by the whole app, kept in localStorage.
import { locale, t } from '$lib/i18n'
import { phone, platform } from '$lib/platform'
import { DEFAULT_STYLE } from '$lib/player/subtitles'
import { DATA, freeColor, GUEST, keyOf, splitPrefs } from '$lib/utils/profiles'
import { load, write } from '$lib/utils/storage'
import { timer } from '$lib/utils/timer'
import type { Addon, Meta, PageName, Prefs, Profile, ProgressEntry, Rating, StackEntry, Station } from '$lib/types'
import { DEFAULT_ADDONS, EXTRAS } from './defaults'
import { askTv } from './tv'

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
  /** Those that were given up on, until they are played again. */
  dropped: Meta[]
  ratings: Rating[]
  /** Favorite radio stations, in the order they were added. */
  radios: Station[]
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
  ...{ skip: true, sounds: true, volume: 100, audio: [] },
  ...{ subMode: 'foreign', subs: [locale], subStyle: DEFAULT_STYLE },
  ...{ maxQuality: 0, version: 'dub', criteria: ['language', 'quality', 'addon'] },
  ...{ zoom: 1, blurUnseen: false, card: ['release'] },
  ...{ step: 10, fineStep: 3, autoNext: true, nextWait: 15, pauseHidden: false, surround: true, hwdec: true },
  updates: true,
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
    dropped: load(keyOf('dropped', profile), []),
    ratings: load(keyOf('ratings', profile), []),
    radios: load(keyOf('radios', profile), []),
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
  addons: load<Addon[] | null>('addons', null) ?? DEFAULT_ADDONS,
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

/** Phone: runs a command on the TV, which answers with its settings. */
export function tell(...command: unknown[]) {
  if (!phone) return
  askTv(phone, command, (state) => {
    app.linked = !!state
    if (state) Object.assign(app, state, { known: true })
  })
}
