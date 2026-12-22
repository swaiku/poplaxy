import type { SourceMemory, Stream } from '$lib/types'
import { isHttp } from '$lib/utils/http'

const RES: [RegExp, number][] = [
  [/\b(2160p?|4k|uhd)\b/i, 2160],
  [/\b1440p?\b/i, 1440],
  [/\b(1080[pi]?|fhd)\b/i, 1080],
  [/\b720p?\b/i, 720],
  [/\b(576|480|360)p?\b/i, 480],
]
const UNKNOWN_RES = 600 // between 480p and 720p
const CAM = /\b(cam|camrip|hdcam|telesync|hdts|ts-?rip)\b/i

const text = (s: Stream) => [s.name, s.title, s.description, s.behaviorHints?.filename].filter(Boolean).join('\n')

// Only direct links can be played: no external page, no other kind of source.
export const isPlayable = (s: Stream) => isHttp(s.url)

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

export function score(stream: Stream, maxHeight: number) {
  const all = text(stream)
  if (CAM.test(all)) return -1
  const res = RES.find(([re]) => re.test(all))?.[1] ?? UNKNOWN_RES
  return res > maxHeight ? 1 : res
}

const FLAG_LETTERS = 0x1f1a5 // distance between the letter A and its flag symbol

// Languages a source announces: flags, otherwise the usual tags of French releases.
// Upper case only, as in file names: "The French Lesson" is not a French version.
// Nothing announced: original version, counted as English.
export function languages(stream: Stream) {
  const all = text(stream)
  const flags = (all.match(/[\u{1F1E6}-\u{1F1FF}]{2}/gu) ?? []).map((flag) => {
    const country = [...flag].map((c) => String.fromCharCode((c.codePointAt(0) ?? 0) - FLAG_LETTERS)).join('')
    return new Intl.Locale(`und-${country}`).maximize().language
  })
  const french = /\b(TRUEFRENCH|FRENCH|VFF|VFQ|VFI|VF2?)\b/.test(all)
  // VOSTFR alone: the French flag is only about the subtitles.
  if (!french && /\bVOSTFR\b/i.test(all) && !/\bmulti\b/i.test(all)) return ['en']
  const found = french ? [...flags, 'fr'] : flags
  return found.length ? found : ['en']
}

// Those filmed in a cinema last, then the preferred language, then the best resolution the screen can show.
// The order of the addon is kept between equals (stable sort).
export function rank(streams: Stream[], maxHeight: number, preferred: string[] = []) {
  return streams
    .filter(isPlayable)
    .map((stream) => {
      const spoken = languages(stream)
      const place = preferred.findIndex((l) => spoken.includes(l))
      const quality = score(stream, maxHeight)
      const tier = Number(quality < 0)
      return { stream, tier, place: place < 0 ? preferred.length : place, quality }
    })
    .sort((a, b) => a.tier - b.tier || a.place - b.place || b.quality - a.quality)
    .map((x) => x.stream)
}

/** The essentials of a source at a glance. */
export function describe(s: Stream) {
  const all = text(s)
  const res = RES.find(([re]) => re.test(all))?.[1]
  const size = all.match(/(\d+(?:[.,]\d+)?)\s?([GM])i?[Bo]\b/i)
  const tags = [
    res && (res === 2160 ? '4K' : `${res}p`),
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
