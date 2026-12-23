import type { Episode, Meta, ProgressEntry, SourceMemory, Video } from '$lib/types'

type Watched = Pick<Meta, 'id' | 'type'> & Partial<Meta>

/** What is kept of a title: enough for its card, without its episodes. */
export const brief = (meta: Watched): Meta => ({
  ...{ id: meta.id, type: meta.type, name: meta.name ?? '', poster: meta.poster, background: meta.background, logo: meta.logo },
  ...{ description: meta.description, releaseInfo: meta.releaseInfo },
})

/** Adds a title first, or takes it away. */
export const toggled = (list: Meta[], meta: Meta) =>
  list.some((m) => m.id === meta.id)
    ? list.filter((m) => m.id !== meta.id)
    : [{ ...brief(meta), genres: meta.genres ?? meta.genre, imdbRating: meta.imdbRating }, ...list]

export const episodeNumber = (v: Episode) => v.episode ?? v.number ?? 0

export const seasonOrder = (videos: Episode[]) =>
  videos.filter((v) => v.season > 0).sort((a, b) => a.season - b.season || episodeNumber(a) - episodeNumber(b))

export const toVideo = (v: Episode): Video => ({
  ...{ id: v.id, season: v.season, episode: v.episode ?? v.number, name: v.name ?? v.title },
  ...(v.imdbSeason && v.imdbEpisode ? { imdb: { season: v.imdbSeason, episode: v.imdbEpisode } } : {}),
})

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

/** The same for someone who watches along: what they had already seen stays, and they never go back. Nothing when nothing changes. */
export function alongside(theirs: { progress: ProgressEntry[]; seen: string[] }, position: Position, now = Date.now()) {
  const { meta, video, pos } = position
  const { progress, seen } = theirs
  if (seen.includes(video.id)) return
  const over = isOver(position)
  const entry = progress.find((e) => e.meta.id === meta.id)
  const place = (v: Video) => (v.season ?? 0) * 10_000 + (v.episode ?? 0)
  const ahead = entry && (entry.video.id === video.id ? !over && entry.pos > pos : place(entry.video) > place(video))
  return {
    progress: ahead ? progress : updateProgress(progress, position, now),
    seen: over ? withTitle([...seen, video.id], meta) : seen,
  }
}

export const isOver = ({ pos, dur, credits = dur * WATCHED }: Position) => dur > 0 && pos >= credits

/** Ids to have seen for a title to be watched: the movie, or the episodes already out. None when they are not known. */
export const watchable = (meta: Watched, now = Date.now()) =>
  meta.type === 'series'
    ? seasonOrder(meta.videos ?? [])
        .filter((v) => !(Date.parse(v.released ?? '') > now))
        .map((v) => v.id)
    : [firstVideo(meta)!.id]

const allSeen = (ids: string[], seen: string[]) => ids.length > 0 && ids.every((id) => seen.includes(id))
export const isWatched = (meta: Watched, seen: string[]) => allSeen(watchable(meta), seen)

/** The id of the title is there too once it is watched: its card does not know its episodes. A new episode takes it away. */
export function withTitle(seen: string[], meta: Watched) {
  const ids = watchable(meta)
  const done = allSeen(ids, seen)
  if (!ids.length || done === seen.includes(meta.id)) return seen
  return done ? [...seen, meta.id] : seen.filter((id) => id !== meta.id)
}

/** Marks a whole title as watched, or not. */
export function markTitle(seen: string[], meta: Watched, on: boolean) {
  const ids = watchable(meta)
  const rest = seen.filter((id) => !ids.includes(id))
  return withTitle(on ? [...rest, ...ids] : rest, meta)
}

/** Watched, or before the episode to resume. `episodes` are in order. */
export const isSeen = (id: string, episodes: Episode[], seen: string[], current?: string) =>
  seen.includes(id) || episodes.findIndex((v) => v.id === id) < episodes.findIndex((v) => v.id === current)

// One entry per title. Once finished, a movie goes away and a series moves on to the next aired episode.
export function updateProgress(list: ProgressEntry[], position: Position, now = Date.now()) {
  const { meta, video, pos, dur, source } = position
  const rest = list.filter((e) => e.meta.id !== meta.id)
  const entry = (v: Video, p: number, d: number): ProgressEntry => ({
    meta: brief(meta),
    video: v,
    pos: p,
    dur: d,
    at: now,
    source,
  })
  if (!isOver(position)) return [entry(video, pos, dur), ...rest].slice(0, KEPT)
  const next = nextEpisode(meta, video, now)
  return next ? [entry(next, 0, 0), ...rest].slice(0, KEPT) : rest
}
