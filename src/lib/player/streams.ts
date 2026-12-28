import type { Criterion, Prefs, SourceMemory, Stream } from '$lib/types'
import { isHttp } from '$lib/utils/http'

const RES: [RegExp, number][] = [
  [/\b(4320p?|8k)\b/i, 4320],
  [/\b(2160p?|4k)\b/i, 2160], // not "UHD" alone: also written on upscaled and 1080p releases
  [/\b1440p?\b/i, 1440],
  [/\b(1080[pi]?|fhd)\b/i, 1080],
  [/\b720p?\b/i, 720],
  [/\b(576|480|360)p?\b/i, 480],
]
const UNKNOWN_RES = 600 // between 480p and 720p
const FILMED = /\b(cam-?rip|hd-?cam|telesync|hd-?t[sc]|ts-?rip)\b/i
// Alone, these are only tags in upper case or after the year: "Cam" may be in a title, and ".ts" a video file.
const FILMED_TAG = /\bCAM\b(?![ ._([-]*(19|20)\d\d\b)|\b(19|20)\d\d[ ._)[\]-]+(TS|TC|[Cc]am)\b/

const text = (s: Stream) => [s.name, s.title, s.description, s.behaviorHints?.filename].filter(Boolean).join('\n')

/** Filmed in a cinema, from what its name says: never offered. */
export const isFilmed = (s: Stream) => FILMED.test(text(s)) || FILMED_TAG.test(text(s))

const YOUTUBE_ID = /^[\w-]{11}$/
/** YouTube id of a trailer that an addon lists among its sources. The other YouTube videos may be the movie itself. */
export function trailerId(s: Stream) {
  if (s.behaviorHints?.bingeGroup !== 'trailer' && !/\btrailer\b/i.test(s.name ?? '')) return
  const id = s.ytId ?? s.externalUrl?.match(/\byoutube\.com\/watch\?v=([\w-]{11})(?![\w-])/)?.[1]
  return id && YOUTUBE_ID.test(id) ? id : undefined
}

// Only direct links can be played: no external page, no other kind of source.
export const isPlayable = (s: Stream) => isHttp(s.url)

/** Opens the title on a streaming platform instead of playing it here. */
export const isLink = (s: Stream) => !isPlayable(s) && !!s.externalUrl?.startsWith('https://')

export const isHls = (url: string) => /\.m3u8(\?|$)/i.test(url)

// A browser cannot send imposed headers, cannot read most MKV files, and often stays silent or black with these codecs.
export const isWebReady = (s: Stream) =>
  isHls(s.url ?? '') ||
  !(
    s.behaviorHints?.notWebReady ||
    s.behaviorHints?.proxyHeaders ||
    /\.(mkv|avi)(\?|$)/i.test(s.url ?? '') ||
    /\b(mkv|avi|hevc|[hx]\.?265|dts|truehd|atmos|e?ac-?3|ddp?\+?[ .]?[257]|dolby.?vision|dovi|dv)/i.test(text(s))
  )

const FULL_HD = 1080
const SHRUNK = 900 // between 720p and 1080p

export function score(stream: Stream, maxHeight: number) {
  const all = text(stream)
  const res = RES.find(([re]) => re.test(all))?.[1] ?? UNKNOWN_RES
  // A screen above 1080p comes with a machine that can shrink a 4K: better than a 720p.
  return res > maxHeight ? (maxHeight > FULL_HD ? SHRUNK : 1) : res
}

const FLAG_LETTERS = 0x1f1a5 // distance between the letter A and its flag symbol
// Kept: asked for every flag of every source, it took half of the time spent sorting them.
const languages = new Map<string, string>()
function languageOf(country: string) {
  const known = languages.get(country) ?? new Intl.Locale(`und-${country}`).maximize().language
  languages.set(country, known)
  return known
}

const SPOKEN: Record<string, string> = {
  ...{ eng: 'en', en: 'en', fre: 'fr', fra: 'fr', fr: 'fr', ita: 'it', spa: 'es', esp: 'es', por: 'pt', ger: 'de', deu: 'de', rus: 'ru' },
  ...{ jap: 'ja', jpn: 'ja', es: 'es' },
}
const SUBBED = new RegExp(`\\b(${Object.keys(SPOKEN).join('|')})[ ._-]?subs?\\b`, 'gi') // "ITASUB", "Eng Sub"
const CODE = `(?:${Object.keys(SPOKEN).join('|')})\\b`
const SUBS_LIST = new RegExp(`\\b(?:subs?|pgs)(?: ?\\(([^)]*)\\)|[ ._:-]+(${CODE}(?:[ ._,/&+-]+${CODE})*)(?![ ._-]?dub))`, 'gi') // "Subs.Ita.Eng.Fra", "Sub(Ita,Eng)"
const CODES = new RegExp(`\\b${CODE}`, 'gi')
const MULTI_SUBS = /\bmulti(ple)?[ ._-]?subs?(titles?)?\b|\bm-?subs\b|dub\/sub\b/i
const DUAL = /\bdual[ ._-]?audio\b|\bmulti[ ._-]?(audios?|dub)\b|\bmulti\b(?![ ._-]?subs?\b)/i
const MULTI = /\bMULT[iI]\b(?![ ._-]?(audios?|dub|subs?)\b)/
// French releases have it before the resolution ("MULTi.1080p"), for French and the original version; the others after it.
const FRENCH_MULTI = new RegExp(`${MULTI.source}.*\\b\\d{3,4}p\\b`)
const MULTI_AUDIO = /\bmulti[ ._-]?(audios?|dub)\b/i // "Dual" is nearly always English and the original
const DUBBED = /\b([a-z]{2,3}[ ._-]?)?dub(bed)?\b/i

export interface Voices {
  /** Languages announced for the audio, or without telling whether they are about the audio. */
  audio: string[]
  /** Those of `audio` the name itself tells, in more than a flag. */
  sure: string[]
  subs: string[]
  /** The audio languages are certain. */
  dubbed: boolean
  /** The original version is there too. */
  dual: boolean
  /** More than two languages. */
  multi: boolean
  /** Subtitles in several languages, maybe without telling which. */
  multiSubs: boolean
}

// Some addons mix everything in one line: "Dubbed / Dual Audio / Multi Subs / flags". The flags are about the audio,
// unless only the subtitles are said to be in several languages. French releases have their own tags, in upper case only,
// as in file names: "The French Lesson" is not a French version.
// shortcut: flags without any tag count as audio, although fansubs use them for subtitles; ask the meta for the original language if it gets in the way
export function voices(stream: Stream): Voices {
  const all = text(stream)
  const flags = (all.match(/[\u{1F1E6}-\u{1F1FF}]{2}/gu) ?? []).map((flag) => {
    const country = [...flag].map((c) => String.fromCharCode((c.codePointAt(0) ?? 0) - FLAG_LETTERS)).join('')
    return languageOf(country)
  })
  const french = /\b(TRUEFRENCH|FRENCH|VOF|VFF|VFQ|VFI|VF2?)\b/.test(all)
  const dual = DUAL.test(all)
  const dubbed = french || dual || DUBBED.test(all)
  const multiSubs = MULTI_SUBS.test(all)
  const rest = all.replace(SUBS_LIST, ' ') // in "ITA JAP sub ENG", what comes before is the audio
  const named = [...rest.matchAll(SUBBED)].map((m) => SPOKEN[m[1].toLowerCase()])
  if (/(?<![a-z])(VOST[ ._-]?FR|SUBFRENCH)\b/i.test(all)) named.push('fr')

  // Listed after "Subs", and nowhere else as a language: its flag is about the subtitles.
  const codes = (list: string) => (list.match(CODES) ?? []).map((code) => SPOKEN[code.toLowerCase()])
  const listed = [...all.matchAll(SUBS_LIST)].flatMap((m) => codes(m[1] ?? m[2]))
  const elsewhere = codes(rest.replace(SUBBED, ' '))
  const flagged = flags.filter((l) => !listed.includes(l) || elsewhere.includes(l))

  // "Fra", not the "fra" of an Italian title.
  const written = [...rest.replace(SUBBED, ' ').matchAll(CODES)]
    .filter(([code]) => /^[A-Z]/.test(code))
    .map(([code]) => SPOKEN[code.toLowerCase()])

  const heard =
    multiSubs && !dubbed ? flagged.filter((l) => written.includes(l)) : dual ? flagged : flagged.filter((l) => !named.includes(l))
  const audio = [...new Set(french ? [...heard, 'fr'] : heard)]
  return {
    audio,
    sure: audio.filter((l) => dual || written.includes(l) || (french && l === 'fr')),
    subs: [...new Set(multiSubs ? [...named, ...listed, ...flags] : [...named, ...listed])],
    dubbed,
    dual,
    multi: MULTI_AUDIO.test(all) || MULTI.test(all),
    multiSubs,
  }
}

export interface Preferences {
  /** Height in pixels above which a source comes last. */
  maxHeight: number
  /** Languages, preferred first. */
  audio: string[]
  subs: string[]
  version: Prefs['version']
  /** What matters most first. */
  criteria: Criterion[]
  /** Names of addons, preferred first. */
  addons: string[]
  /** Season and number of what will be played. */
  episode?: [number, number]
}

const NEVER = 1000 // after any place in a list
/** Place of the first of these languages that is there. */
const place = (preferred: string[], there: string[]) => {
  const i = preferred.findIndex((l) => there.includes(l))
  return i < 0 ? NEVER : i
}

function languagePlace(stream: Stream, { audio, subs, version }: Preferences) {
  const v = voices(stream)
  const there = v.audio.length ? v.audio : ['en'] // nothing announced: original version, counted as English
  // A flag alone may be a mistake of the addon.
  const named = Math.min(place(audio, there.includes('en') ? [...v.sure, 'en'] : v.sure), place(audio, there) + 0.5)
  const unnamed = v.multi && !v.audio.length
  const french = unnamed && FRENCH_MULTI.test(text(stream)) ? place(audio, ['fr']) + 0.75 : NEVER // very likely, after what is written
  const dub = Math.min(named, french)
  const sub = Math.min(place(subs, v.subs), v.multiSubs ? subs.length : NEVER)
  if (version === 'any') return Math.min(dub, sub)
  if (version === 'sub') return sub < NEVER ? sub : v.dubbed && !v.dual ? NEVER + 1 : NEVER
  if (dub < NEVER || !audio.length) return dub
  // The languages are not named: maybe dubbed and likely subtitled. Better than surely not dubbed.
  if (unnamed && v.multiSubs) return NEVER - 0.5
  return NEVER + Math.min(sub, unnamed ? subs.length + 0.5 : NEVER) // at least subtitled
}

const SERVICE = /^[A-Z]{2,3}(?![A-Za-z])/ // initials of the hosting service: they say nothing of the source
const NOT_READY = /⬇|⏳|\bdownload\b/i // the service still has to fetch the file

/** "[Label] Name": whatever it means, the addon sorted its sources by it. A resolution is not one, the criteria take care of it. */
function label({ name = '' }: Stream) {
  const found = name.match(/^\s*\[([^\]]+)\]/)?.[1] ?? ''
  return RES.some(([re]) => re.test(found)) ? '' : found.replace(SERVICE, '').trim()
}

/** Place of each label for its addon. Those it mixes are equal; one that starts after the end of the others comes after them. */
function labelPlaces(streams: Stream[]) {
  const names = streams.map(label)
  const places = new Map<string, number>()
  let place = 0
  let end = -1 // last source of the labels met so far
  names.forEach((name, i) => {
    if (places.has(name)) return
    if (i > end && i) place++
    places.set(name, place)
    end = Math.max(end, names.lastIndexOf(name))
  })
  return places
}

// What is ready to play, the blocks of each addon in its own order, then what matters to the viewer.
// The order of the addon is kept between equals (stable sort).
export function rank(streams: Stream[], preferences: Preferences) {
  const { criteria, maxHeight, addons, episode: [season, number] = [] } = preferences
  // Between equals, the file of the episode before that of a whole season.
  const exact = season === undefined ? undefined : new RegExp(`\\b(s0*${season}[ ._-]?e|${season}x)0*${number}\\b`, 'i')
  const playable = streams.filter(isPlayable)
  const blocks = new Map([...new Set(playable.map((s) => s.addon))].map((a) => [a, labelPlaces(playable.filter((s) => s.addon === a))]))
  return playable
    .map((stream) => {
      const quality = score(stream, maxHeight)
      const places = { language: languagePlace(stream, preferences), quality: -quality, addon: place(addons, [stream.addon ?? '']) }
      return {
        stream,
        keys: [
          Number(NOT_READY.test(label(stream))),
          blocks.get(stream.addon)!.get(label(stream))!,
          ...criteria.map((c) => places[c]),
          Number(!exact?.test(text(stream))),
        ],
      }
    })
    .sort((a, b) => a.keys.reduce((found, key, i) => found || key - b.keys[i], 0))
    .map((x) => x.stream)
}

/** The essentials of a source at a glance. */
export function describe(s: Stream) {
  const all = text(s)
  const res = RES.find(([re]) => re.test(all))?.[1]
  const size = all.match(/(\d+(?:[.,]\d+)?)\s?([GM])i?[Bo]\b/i)
  const tags = [
    res && (res === 4320 ? '8K' : res === 2160 ? '4K' : `${res}p`),
    /\b(dolby.?vision|dovi|dv)\b/i.test(all) && 'Dolby Vision',
    /\bhdr(10)?\b/i.test(all) && 'HDR',
    /\b(hevc|[hx]\.?265)\b/i.test(all) && 'HEVC',
    /\bav1\b/i.test(all) && 'AV1',
    size && `${size[1].replace(',', '.')} ${size[2].toUpperCase()}B`,
  ].filter((tag): tag is string => !!tag)
  const lines = [s.behaviorHints?.filename, ...(s.title ?? s.description ?? '').split('\n'), s.name]
  return { tags, addon: s.addon ?? '', detail: lines.map((l) => l?.trim()).find(Boolean) ?? '' }
}

// What is kept about a source: never its address, which expires and may hold a personal key.
export const remember = (s: Stream): SourceMemory => ({
  addon: s.addon,
  name: s.name,
  title: s.title ?? s.description,
  group: s.behaviorHints?.bingeGroup,
})

/** The source used last time if it still exists, then the same release (next episode), otherwise the best one. */
export const pick = (streams: Stream[], last?: SourceMemory): Stream | undefined =>
  (last &&
    (streams.find((s) => s.addon === last.addon && s.name === last.name && (s.title ?? s.description) === last.title) ??
      streams.find((s) => last.group && s.addon === last.addon && s.behaviorHints?.bingeGroup === last.group))) ||
  streams[0]
