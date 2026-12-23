import type { Subtitle, SubtitleMode, SubtitleStyle, Track } from '$lib/types'

export const DEFAULT_STYLE: SubtitleStyle = {
  size: 1,
  position: 5,
  color: '#ffffff',
  edge: 'outline',
  edgeColor: '#000000',
  background: '#000000',
  opacity: 0,
  bold: false,
  original: true,
}

type Look = Pick<SubtitleStyle, 'color' | 'edge' | 'edgeColor' | 'background' | 'opacity'>
const classic: Look = { color: '#ffffff', edge: 'outline', edgeColor: '#000000', background: '#000000', opacity: 0 }
export const PRESETS = {
  classic,
  cinema: { ...classic, color: '#ffe14d' },
  boxed: { ...classic, edge: 'none', opacity: 75 },
  soft: { ...classic, color: '#d9d9d9', edge: 'shadow' },
} satisfies Record<string, Look>

export const matches = (style: SubtitleStyle, look: Look) => (Object.keys(look) as (keyof Look)[]).every((k) => style[k] === look[k])

/** Height of a normal line of text, in % of the height of the screen: the size used by Media3 and mpv. */
export const NORMAL_SIZE = 5.33

// Browsers only offer shadows to draw an outline: one in each of 8 directions.
const DIRECTIONS = 8
const WIDTH = 0.05 // em
const around = Array.from({ length: DIRECTIONS }, (_, i) => (i * 2 * Math.PI) / DIRECTIONS).map(
  (angle) => `${(Math.cos(angle) * WIDTH).toFixed(3)}em ${(Math.sin(angle) * WIDTH).toFixed(3)}em 0.02em`,
)
const EDGES = { outline: around, shadow: ['0.05em 0.05em 0.08em'], none: [] }

/** The style in CSS, for the browser engine and the preview of the settings. The size is left to the caller. */
export const toCss = ({ color, edge, edgeColor, background, opacity, bold }: SubtitleStyle) =>
  `color: ${color}; font-weight: ${bold ? 700 : 500}; background: color-mix(in srgb, ${background} ${opacity}%, transparent); text-shadow: ${
    EDGES[edge].map((shadow) => `${shadow} ${edgeColor}`).join(', ') || 'none'
  }`

/** Only holds the lines a dub needs (signs, dialogue in another language): it looks empty most of the time. */
export const isForced = (track: Track) => track.forced || /forc[eé]/i.test(track.title)

interface Request {
  mode: SubtitleMode
  /** Subtitle languages, preferred first. */
  languages: string[]
  /** Language being spoken, empty when the file does not say. */
  spoken: string
  codeOf: (lang: string) => string
}

/**
 * Subtitles to show, or null. For each language: the file first, then the addons.
 * `foreign` stops at the spoken language: what is preferred to it still needs subtitles, the rest does not.
 * Only the forced track of that language, if any, is shown then.
 */
export function subtitleToShow(tracks: Track[], externals: Subtitle[], { mode, languages, spoken, codeOf }: Request) {
  if (mode === 'never') return null
  const inFile = tracks.filter((x) => x.type === 'sub' && !x.external)
  const heard = mode === 'foreign' ? languages.indexOf(spoken) : -1
  for (const l of heard < 0 ? languages : languages.slice(0, heard)) {
    const found = inFile.find((x) => codeOf(x.lang) === l && !isForced(x)) ?? externals.find((x) => codeOf(x.lang) === l)
    if (found) return found
  }
  return inFile.find((x) => heard >= 0 && codeOf(x.lang) === spoken && isForced(x)) ?? null
}
