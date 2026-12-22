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
  const groups = new Map<string, LanguageGroup>()
  for (const version of versions) {
    const code = codeOf(version.lang)
    const group = groups.get(code) ?? { code, versions: [], index: -1 }
    if (version.key === selected) group.index = group.versions.length
    group.versions.push(version)
    groups.set(code, group)
  }
  const place = (g: LanguageGroup) => {
    if (g.versions.some((v) => !v.subtitle)) return -1
    const i = preferred.indexOf(g.code)
    return i < 0 ? preferred.length : i
  }
  return [...groups.values()].sort((a, b) => place(a) - place(b) || nameOf(a.code).localeCompare(nameOf(b.code)))
}
