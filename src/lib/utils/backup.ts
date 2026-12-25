// Everything the app remembers, as one file: to keep it safe, or to move it to another device.
import { DATA } from './profiles'

/** Values of localStorage, still written as JSON. */
export type Saved = Record<string, string>

const APP = 'poplaxy'
const FORMAT = 1
const LISTS = ['addons', 'profiles', ...DATA]
const KEYS = new RegExp(`^(${['addons', 'profiles', 'profile', 'welcome'].join('|')}|(prefs|${DATA.join('|')})(@[a-z0-9]+)?)$`)

export const isSaved = (key: string) => KEYS.test(key)

export const backupFile = (saved: Saved) => JSON.stringify({ app: APP, format: FORMAT, saved })

// The file may come from anywhere: only known keys, of the right kind, and addons at the addresses the app accepts.
function isValid(key: string, text: unknown) {
  if (!isSaved(key) || typeof text !== 'string') return false
  const value = JSON.parse(text)
  const [name] = key.split('@')
  if (name === 'profile' || name === 'welcome') return typeof value === 'string'
  if (name === 'prefs') return !!value && typeof value === 'object' && !Array.isArray(value)
  if (!LISTS.includes(name) || !Array.isArray(value)) return false
  if (name === 'addons') return value.every((a) => typeof a?.base === 'string' && (a.base === './libre' || a.base.startsWith('https://')))
  return name !== 'profiles' || (value.length > 0 && value.every((p) => /^[a-z0-9]*$/.test(p?.id) && typeof p.name === 'string'))
}

/** Nothing when it is not a whole backup of Poplaxy. */
export function readBackup(text: string): Saved | undefined {
  try {
    const { app, format, saved } = JSON.parse(text)
    const entries = Object.entries(saved)
    if (app === APP && format === FORMAT && 'addons' in saved && entries.every(([k, v]) => isValid(k, v))) return saved
  } catch {
    // not even JSON
  }
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

export function collect(store: Store): Saved {
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i)!).filter(isSaved)
  return Object.fromEntries(keys.map((key) => [key, store.getItem(key)!]))
}

/** Replaces everything. When it does not fit, what was there comes back. */
export function replace(store: Store, saved: Saved) {
  const before = collect(store)
  const put = (values: Saved) => {
    for (const key of Object.keys(collect(store))) store.removeItem(key)
    for (const [key, value] of Object.entries(values)) store.setItem(key, value)
  }
  try {
    put(saved)
  } catch (e) {
    put(before)
    throw e
  }
}
