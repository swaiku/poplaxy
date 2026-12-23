import { t } from '$lib/i18n'
import { isForced } from './subtitles'
import type { Subtitle, Track, TrackId } from '$lib/types'

/** One version of a language: a track of the file, or a subtitle file from an addon. */
export interface Version {
  key: TrackId
  lang: string
  detail: string
  codec?: string
  forced?: boolean
  /** Set for a subtitle file from an addon. */
  subtitle?: Subtitle
}

/** Subtitle formats worth telling apart: those that do not follow every setting. mpv and Media3 name them differently. */
export function formatOf(codec = '') {
  if (/\bass\b|ssa/i.test(codec)) return 'ASS'
  return /pgs|dvd|dvb|vobsub/i.test(codec) ? t('Image') : undefined
}

export interface LanguageGroup {
  code: string
  versions: Version[]
  /** Place of the selected version, -1 when there is none. */
  index: number
}

interface Options {
  selected: TrackId | undefined
  /** Languages to show first. */
  preferred: string[]
  codeOf: (lang: string) => string
  nameOf: (code: string) => string
}

/** One group per language: the preferred ones first, then those found in the file, then the others by name. */
export function groupByLanguage(tracks: Track[], externals: Subtitle[], { selected, preferred, codeOf, nameOf }: Options): LanguageGroup[] {
  const versions: Version[] = [
    // Forced subtitles last: choosing a language must show something.
    ...tracks
      .filter((x) => !x.external)
      .sort((a, b) => Number(isForced(a)) - Number(isForced(b)))
      .map((x) => ({ key: x.id, lang: x.lang, detail: x.title, codec: x.codec, forced: isForced(x) })),
    ...externals.map((s) => ({ key: s.url, lang: s.lang, detail: s.subtitleFileName ?? '', subtitle: s })),
  ]
  const codes = [...new Set(versions.map((v) => codeOf(v.lang)))]
  const groups = codes.map((code): LanguageGroup => {
    const own = versions.filter((v) => codeOf(v.lang) === code)
    return { code, versions: own, index: own.findIndex((v) => v.key === selected) }
  })
  const place = (g: LanguageGroup) => {
    const i = preferred.indexOf(g.code)
    return i < 0 ? preferred.length + Number(g.versions.every((v) => v.subtitle)) : i
  }
  return groups.sort((a, b) => place(a) - place(b) || nameOf(a.code).localeCompare(nameOf(b.code)))
}

/** Audio track to switch to: the first of these languages found in the file, unless it already plays. */
export function audioToSelect(tracks: Track[], languages: string[], codeOf: (lang: string) => string) {
  const audio = tracks.filter((x) => x.type === 'audio')
  const language = languages.find((l) => audio.some((x) => codeOf(x.lang) === l))
  const matching = audio.filter((x) => codeOf(x.lang) === language)
  return matching.some((x) => x.selected) ? undefined : matching[0]
}
