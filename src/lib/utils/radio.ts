// Radio Browser, the open directory of radio stations: https://api.radio-browser.info
import type { Station } from '$lib/types'
import { isHttp } from './http'
import { plain } from './search'

// Spreads the requests over the servers of the project.
export const RADIO_BROWSER = 'https://all.api.radio-browser.info/json'
export const STATIONS = 48 // per request

/** What is read of a station of Radio Browser, which anyone can edit. */
export interface RawStation {
  stationuuid: string
  name?: string
  url?: string
  /** Without its playlists and redirections. */
  url_resolved?: string
  favicon?: string
  homepage?: string
  countrycode?: string
  tags?: string
  codec?: string
  bitrate?: number
}

export interface StationFilter {
  name?: string
  country?: string
  /** Its English name. */
  language?: string
  genre?: string
}

/** The most listened to first. `secure`: a web page cannot play what is served over http. */
export function stationsUrl({ name, country, language, genre }: StationFilter, page: number, secure: boolean) {
  const asked = new URLSearchParams({
    ...{ hidebroken: 'true', order: 'clickcount', reverse: 'true' },
    ...{ limit: String(STATIONS), offset: String(page * STATIONS) },
    ...(name && { name }),
    ...(country && { countrycode: country }),
    ...(language && { language }),
    ...(genre && { tag: genre }),
    ...(secure && { is_https: 'true' }),
  })
  return `${RADIO_BROWSER}/stations/search?${asked}`
}

const TAGS = 3 // shown under the name
const QUALITY = /\s*\((aac|mp3|ogg|opus|flac|hls|\d+ ?k)[^)]*\)$/i // "Radio (AAC 192)"
const sameRadio = (s: Station) => `${plain(s.name)}|${s.country}`

// Only over https, which most of those listed over http also answer.
const secured = (url?: string) => (isHttp(url) ? url.replace(/^http:/i, 'https:') : undefined)
function siteOf(homepage?: string) {
  try {
    return isHttp(homepage) ? `https://${new URL(homepage).host}` : undefined
  } catch {
    return undefined
  }
}

/** Adds what can be played, each radio once: it is often listed again for each quality. */
export function addStations(before: Station[], raw: RawStation[]) {
  const known = new Map(before.flatMap((s) => [s.id, sameRadio(s)].map((key) => [key, s] as const)))
  const added: Station[] = []
  for (const r of raw) {
    const url = r.url_resolved || r.url
    const name = r.name?.trim().replace(QUALITY, '')
    if (!isHttp(url) || !name) continue
    const station: Station = {
      ...{ id: r.stationuuid, name, url },
      logo: secured(r.favicon),
      site: siteOf(r.homepage),
      country: r.countrycode || undefined,
      tags: (r.tags ?? '').split(',').filter(Boolean).slice(0, TAGS),
      quality: [r.codec !== 'UNKNOWN' && r.codec, r.bitrate && `${r.bitrate} kbit/s`].filter(Boolean).join(' '),
    }
    const same = known.get(station.id) ?? known.get(sameRadio(station))
    if (same) {
      same.logo ??= station.logo
      continue
    }
    known.set(station.id, station).set(sameRadio(station), station)
    added.push(station)
  }
  return [...before, ...added]
}

/** Instead of a logo: "Radio Swiss Jazz" → "RS" */
export const initials = (name: string) =>
  (name.match(/[\p{L}\p{N}]+/gu) ?? [])
    .slice(0, 2)
    .map((word) => [...word][0].toUpperCase())
    .join('')

/** What is playing, unless the station only repeats its own name there. */
export const songOf = (text: string, station: string) =>
  /[\p{L}\p{N}]/u.test(text) && !plain(text).startsWith(plain(station)) ? text.trim() : ''

/** Always the same color for a name, in degrees. */
export const hueOf = (name: string) => [...name].reduce((hue, c) => (hue * 31 + c.codePointAt(0)!) % 360, 0)

/** The country of the system: "fr-CH" is Switzerland, "fr" alone France. */
export const countryOf = (language: string) => new Intl.Locale(language).maximize().region

/** The one after, or before; the list goes round. */
export const neighbour = (list: Station[], id: string, step: 1 | -1) =>
  list[(list.findIndex((s) => s.id === id) + step + list.length) % list.length]

const RETRIES = [1, 2, 5, 10, 20, 30, 30, 60, 60] // s
/** How long to wait before asking again for a station that was cut, in ms; nothing once it is time to give up. */
export const retryDelay = (tries: number) => (RETRIES[tries] === undefined ? undefined : RETRIES[tries] * 1000)

/** Never 0 before the end. Both in ms. */
export const minutesLeft = (until: number, now: number) => Math.max(0, Math.ceil((until - now) / 60_000))

const LEAST = 6 // dB between the lowest and the highest bar: below, a steady sound would jump around
const SILENT = -60 // dB
/** Heights from 0 to 1 of the last `count` levels, in dB, compared with those before: some radios are always loud. */
export function barsOf(levels: number[], count: number) {
  const heard = levels.filter((level) => level > SILENT)
  const top = Math.max(...heard)
  const range = Math.max(top - Math.min(...heard), LEAST)
  const last = levels.slice(-count).map((level) => (level > SILENT ? 1 - (top - level) / range : 0))
  return [...Array<number>(count - last.length).fill(0), ...last]
}
