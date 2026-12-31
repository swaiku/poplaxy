import type { Episode, EpisodeInfo, Meta, ProgressEntry, SourceMemory, Video } from '$lib/types'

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

/** Under the name found elsewhere, in the language of the app, when there is one. */
export const renamed = <T extends Pick<Video, 'id' | 'name'>>(video: T, infos: Record<string, EpisodeInfo>): T => ({
  ...video,
  name: infos[video.id]?.name ?? video.name,
})

/** What "Play" starts for a title never opened before: the movie, or the first episode if there is one. */
export function firstVideo(meta: Watched): Video | undefined {
  if (meta.type !== 'series') return { id: meta.behaviorHints?.defaultVideoId ?? meta.id }
  const first = seasonOrder(meta.videos ?? [])[0]
  return first && toVideo(first)
}

/** When the date is unknown, it is taken as out. */
export const isUpcoming = (v: Episode, now = Date.now()) => Date.parse(v.released ?? '') > now

/** The next episode to come out, when its date is known. */
export const upcoming = (meta: Watched, now = Date.now()) => seasonOrder(meta.videos ?? []).find((v) => isUpcoming(v, now))

function following(meta: Watched, video: Video) {
  const all = seasonOrder(meta.videos ?? [])
  const i = all.findIndex((v) => v.id === video.id)
  return i >= 0 ? all[i + 1] : undefined
}

export function nextEpisode(meta: Watched, video: Video, now = Date.now()) {
  const next = following(meta, video)
  return next && !isUpcoming(next, now) ? toVideo(next) : undefined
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
export const KEPT = 50 // titles to resume, and as many series that wait for an episode
const RECHECK = 24 * 3600 * 1000 // ms: dates move, and new seasons are announced
const FINISHED = /^(ended|finished)$/i // Cinemeta, Anime Kitsu

/** When to look for the episode after `video`, which is not out. Nothing for a series that is over. */
function nextCheck(meta: Watched, video: Video, now: number) {
  if (meta.type !== 'series') return
  if (!meta.videos) return now // the details could not be read
  const next = following(meta, video)
  if (!next && FINISHED.test(meta.status ?? '')) return
  return Math.min(Date.parse(next?.released ?? '') || Infinity, now + RECHECK)
}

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

/** A source that only plays from its beginning does not erase how far the viewer had got. */
export const losesPlace = (list: ProgressEntry[], { video, pos, dur }: Pick<Position, 'video' | 'pos' | 'dur'>, seekable: boolean) =>
  !seekable && list.some((e) => e.video.id === video.id && e.pos > (e.percent ? (100 * pos) / dur : pos))

export const isOver = ({ pos, dur, credits = dur * WATCHED }: Position) => dur > 0 && pos >= credits

/** Ids to have seen for a title to be watched: the movie, or the episodes already out. None when they are not known. */
export const watchable = (meta: Watched, now = Date.now()) =>
  meta.type === 'series'
    ? seasonOrder(meta.videos ?? [])
        .filter((v) => !isUpcoming(v, now))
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

/** Ids of the episodes watched, or before the one to resume. `episodes` are in order. */
export function seenAmong(episodes: Episode[], seen: string[], current?: string) {
  const watched = new Set(seen)
  const at = episodes.findIndex((v) => v.id === current)
  return new Set(episodes.filter((v, i) => i < at || watched.has(v.id)).map((v) => v.id))
}

/** Cuts a long list into parts. A single one when it fits. */
export const parts = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

/** `count` items in a row, starting just before the one at `index` when there are enough after it. */
export function around<T>(list: T[], index: number, count: number) {
  const from = Math.max(0, Math.min(index - 1, list.length - count))
  return list.slice(from, from + count)
}

// One entry per title. Once finished, a movie goes away and a series moves on to the next aired episode, or waits for it at the end of the list.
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
  if (!isOver(position)) return kept([entry(video, pos, dur), ...rest])
  const next = nextEpisode(meta, video, now)
  if (next) return kept([entry(next, 0, 0), ...rest])
  const waiting = nextCheck(meta, video, now)
  return waiting ? kept([{ ...entry(video, 0, 0), waiting }, ...rest]) : rest
}

/** The most recent ones, those that wait for an episode last. */
export const kept = (list: ProgressEntry[]) => [
  ...list.filter((e) => !e.waiting).slice(0, KEPT),
  ...list.filter((e) => e.waiting).slice(0, KEPT),
]

/** With the episodes of a series known again: the one it waited for may be out. */
export function moveOn(list: ProgressEntry[], meta: Watched, now = Date.now()) {
  const entry = list.find((e) => e.waiting && e.meta.id === meta.id)
  if (!entry || !meta.videos) return list
  // The saved name and pictures may come from a better source than the addon.
  const moved = updateProgress(
    list,
    { meta: { ...meta, ...entry.meta }, video: entry.video, pos: 1, dur: 1, credits: 0, source: entry.source },
    now,
  )
  const next = moved.find((e) => e.meta.id === meta.id)
  const released = Date.parse(meta.videos.find((v) => v.id === next?.video.id)?.released ?? '') || 0
  if (!next || next.waiting || released > entry.at) return moved
  // It was already out: nothing new, so the series keeps the place of its last episode.
  return kept(moved.map((e) => (e === next ? { ...e, at: entry.at } : e)).sort((a, b) => b.at - a.at))
}
