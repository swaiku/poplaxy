// What belongs to each person who shares the device. The first profile has no id and keeps the keys used without profiles.
import type { Prefs, Profile } from '$lib/types'

export const DATA = ['progress', 'seen', 'searches', 'watchlist', 'liked', 'dropped', 'ratings', 'radios'] as const
/** Those of the device until v0.6.1. */
const LATE = ['card', 'blurUnseen', 'autoNext', 'nextWait'] as const satisfies (keyof Prefs)[]
const PERSONAL: (keyof Prefs)[] = [
  ...LATE,
  'version',
  'audio',
  'subMode',
  'subs',
  'subStyle',
  'hiddenTabs',
  'screens',
  'discord',
  'radio',
  'radioCountry',
]

/** What a person can clear from the settings. */
export const HISTORY = ['progress', 'seen', 'searches'] as const satisfies (typeof DATA)[number][]

/** Nothing they watch or change for themselves is kept. */
export const GUEST = 'guest'

export const keyOf = (key: string, profile: string) => (profile ? `${key}@${profile}` : key)

/** Those of a person, and those of the device. */
export function splitPrefs<P extends Partial<Prefs>>(prefs: P): { own: Partial<P>; device: Partial<P> } {
  const isOwn = ([key]: [string, unknown]) => (PERSONAL as string[]).includes(key)
  const all = Object.entries(prefs)
  return {
    own: Object.fromEntries(all.filter(isOwn)) as Partial<P>,
    device: Object.fromEntries(all.filter((x) => !isOwn(x))) as Partial<P>,
  }
}

/** Prefs of a profile other than the first: `own` is what was saved for them, `first` holds those of the device too. */
export function prefsOf(first: Partial<Prefs>, own: Partial<Prefs>): Partial<Prefs> {
  // shortcut: until something is saved for them, they follow the first profile on these; remove once nobody comes from v0.6.1.
  const late = Object.fromEntries(LATE.filter((key) => key in first).map((key) => [key, first[key]]))
  return { ...splitPrefs(first).device, ...late, ...own }
}

export const COLORS = ['#e5383b', '#3b82f6', '#22a565', '#b7791f', '#a855f7', '#db2777', '#0891b2', '#64748b']
/** A color nobody has yet, if any is left. */
export const freeColor = (profiles: Profile[]) =>
  COLORS.find((c) => !profiles.some((p) => p.color === c)) ?? COLORS[profiles.length % COLORS.length]
