import type { Episode, Meta, ProgressEntry, SourceMemory, Video } from '$lib/types'

type Watched = Pick<Meta, 'id' | 'type'> & Partial<Meta>

export const episodeNumber = (v: Episode) => v.episode ?? v.number ?? 0

export const seasonOrder = (videos: Episode[]) =>
  videos.filter((v) => v.season > 0).sort((a, b) => a.season - b.season || episodeNumber(a) - episodeNumber(b))

export const toVideo = (v: Episode): Video => ({ id: v.id, season: v.season, episode: v.episode ?? v.number, name: v.name ?? v.title })

/** What "Play" starts for a title never opened before: the movie, or the first episode if there is one. */
export function firstVideo(meta: Watched): Video | undefined {
  if (meta.type !== 'series') return { id: meta.behaviorHints?.defaultVideoId ?? meta.id }
  const first = seasonOrder(meta.videos ?? [])[0]
  return first && toVideo(first)
}

export function nextEpisode(meta: Watched, video: Video, now = Date.now()) {
  const all = seasonOrder(meta.videos ?? [])
  const i = all.findIndex((v) => v.id === video.id)
  const next = i >= 0 ? all[i + 1] : undefined
  return next && !(Date.parse(next.released ?? '') > now) ? toVideo(next) : undefined
}

export interface Position {
  meta: Watched
  video: Video
  pos: number
  dur: number
  source?: SourceMemory
  /** Start of the credits: from there the title counts as watched. */
  credits?: number
}

const WATCHED = 0.93 // share of a title after which it counts as watched, when the credits are unknown
const KEPT = 50 // titles to resume

// One entry per title. Once finished, a movie goes away and a series moves on to the next aired episode.
export function updateProgress(
  list: ProgressEntry[],
  { meta, video, pos, dur, source, credits = dur * WATCHED }: Position,
  now = Date.now(),
) {
  const rest = list.filter((e) => e.meta.id !== meta.id)
  const entry = (v: Video, p: number, d: number): ProgressEntry => ({
    meta: {
      id: meta.id,
      type: meta.type,
      name: meta.name ?? '',
      poster: meta.poster,
      background: meta.background,
      logo: meta.logo,
      description: meta.description,
      releaseInfo: meta.releaseInfo,
    },
    video: v,
    pos: p,
    dur: d,
    at: now,
    source,
  })
  if (!(dur > 0 && pos >= credits)) return [entry(video, pos, dur), ...rest].slice(0, KEPT)
  const next = nextEpisode(meta, video, now)
  return next ? [entry(next, 0, 0), ...rest].slice(0, KEPT) : rest
}
