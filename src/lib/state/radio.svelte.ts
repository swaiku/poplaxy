import { countryName } from '$lib/i18n/format'
import { platform } from '$lib/platform'
import { langCode } from '$lib/player/engine.svelte'
import type { Station } from '$lib/types'
import { getJson } from '$lib/utils/http'
import { capitalized } from '$lib/utils/languages'
import { addStations, countryOf, RADIO_BROWSER, STATIONS, stationsUrl, type RawStation } from '$lib/utils/radio'
import { app, save, setPref } from './app.svelte'

const TYPING = 250 // ms without a keystroke before searching

export type StationFilterName = 'country' | 'language' | 'genre'

/** The stations that match a text and the filters, page after page. Only asked for while `wanted`. */
export function createStations(text: () => string, wanted: () => boolean = () => true) {
  let genre = $state<string>()
  let language = $state<string>()
  let everywhere = $state(false)
  let picking = $state<StationFilterName>()
  let list = $state.raw<Station[]>([])
  let more = $state(false)
  let failed = $state(false)
  let shownFor = $state('') // what the list answers
  let page = 0
  let loading = false

  const name = $derived(text().trim())
  const searching = $derived(name.length > 1)
  // The country of the system is only a start: a name is looked for in all of them, unless one was chosen.
  const country = $derived(
    everywhere && searching ? '' : (app.prefs.radioCountry ?? (searching ? '' : countryOf(navigator.language)) ?? ''),
  )
  const filter = $derived({ name: searching ? name : undefined, country, language, genre })
  const asked = $derived(JSON.stringify(filter))

  async function load(next = 0) {
    if (next && loading) return
    loading = true
    const key = asked
    const raw = await getJson<RawStation[]>(stationsUrl(filter, next, !platform.nativePlayer)).catch(() => undefined)
    if (key !== asked) return // something else was asked in the meantime
    loading = false
    failed = !raw
    if (raw) {
      list = addStations(next ? list : [], raw)
      more = raw.length === STATIONS
      page = next
    } else if (!next) list = []
    shownFor = key
  }
  $effect(() => {
    void asked
    if (!wanted()) return
    const waiting = setTimeout(() => load(), searching ? TYPING : 0)
    return () => clearTimeout(waiting)
  })

  return {
    /** Filter whose choices are open. */
    get picking() {
      return picking
    },
    set picking(value) {
      picking = value
    },
    get country() {
      return country
    },
    set country(value: string) {
      everywhere = false
      setPref('radioCountry', value)
    },
    get language() {
      return language
    },
    set language(value) {
      language = value
    },
    get genre() {
      return genre
    },
    set genre(value) {
      genre = value
    },
    get list() {
      return list
    },
    /** There may be others. */
    get more() {
      return more
    },
    get failed() {
      return failed
    },
    get busy() {
      return wanted() && shownFor !== asked
    },
    get searching() {
      return searching
    },
    /** A filter leaves some out. */
    get narrowed() {
      return !!(country || language || genre)
    },
    retry: () => load(list.length ? page + 1 : 0),
    loadMore: () => load(page + 1),
    /** Without any filter, for this search. */
    widen() {
      everywhere = true
      genre = language = undefined
    },
  }
}
export type Stations = ReturnType<typeof createStations>

const byName = (a: readonly [string, string], b: readonly [string, string]) => a[1].localeCompare(b[1])

/** Those that have stations. */
export async function fetchCountries() {
  const all = await getJson<{ name: string }[]>(`${RADIO_BROWSER}/countrycodes?hidebroken=true`)
  return all
    .flatMap(({ name: code }) => {
      const name = countryName(code)
      return name ? [[code, name] as const] : []
    })
    .toSorted(byName)
}

/** Those that have stations, without the free texts people wrote instead of a language. */
export async function fetchLanguages() {
  const all = await getJson<{ name: string; iso_639: string | null }[]>(`${RADIO_BROWSER}/languages?hidebroken=true`)
  const found = all
    .flatMap(({ name, iso_639: code }) =>
      code && langCode(code) && capitalized(code).toLowerCase() !== code ? [[name, capitalized(code)] as const] : [],
    )
    .toSorted(byName)
  for (const [name, label] of found) languages.set(name, label)
  return found
}

/** "french" → "Français" */
const languages = new Map<string, string>()
export const languageName = (name: string) => languages.get(name) ?? name

/** Radio Browser counts the plays to sort its stations, and asks the apps to tell them. */
export const countPlay = (station: Station) => void getJson(`${RADIO_BROWSER}/url/${encodeURIComponent(station.id)}`).catch(() => {})

export const isFavorite = (station: Station) => app.radios.some((s) => s.id === station.id)

// shortcut: a favorite keeps the address it had, ask Radio Browser for the new one when stations are seen to move
export function toggleFavorite(station: Station) {
  app.radios = isFavorite(station) ? app.radios.filter((s) => s.id !== station.id) : [...app.radios, station]
  save('radios', app.radios)
}
