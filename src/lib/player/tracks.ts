import type { Subtitle, Track, TrackId } from '$lib/types'

/** One version of a language: a track of the file, or a subtitle file from an addon. */
export interface Version {
  key: TrackId
  lang: string
  detail: string
  /** Set for a subtitle file from an addon. */
  subtitle?: Subtitle
}

export interface LanguageGroup {
  code: string
  versions: Version[]
  /** Place of the selected version, -1 when there is none. */
  index: number
}

interface Options {
  selected: TrackId | undefined
  /** Languages to show right after those of the file. */
  preferred: string[]
  codeOf: (lang: string) => string
  nameOf: (code: string) => string
}

/** One group per language: those found in the file first, then the preferred ones, then the others by name. */
export function groupByLanguage(tracks: Track[], externals: Subtitle[], { selected, preferred, codeOf, nameOf }: Options): LanguageGroup[] {
  const versions: Version[] = [
    ...tracks.filter((x) => !x.external).map((x) => ({ key: x.id, lang: x.lang, detail: x.title })),
    ...externals.map((s) => ({ key: s.url, lang: s.lang, detail: s.subtitleFileName ?? 'OpenSubtitles', subtitle: s })),
  ]
  const codes = [...new Set(versions.map((v) => codeOf(v.lang)))]
  const groups = codes.map((code): LanguageGroup => {
    const own = versions.filter((v) => codeOf(v.lang) === code)
    return { code, versions: own, index: own.findIndex((v) => v.key === selected) }
  })
  const place = (g: LanguageGroup) => {
    if (g.versions.some((v) => !v.subtitle)) return -1
    const i = preferred.indexOf(g.code)
    return i < 0 ? preferred.length : i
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
