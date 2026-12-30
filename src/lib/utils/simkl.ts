// What Simkl knows of a person and what this device knows, brought together. Nothing here asks the network.
// `Known` is what both had the last time: comparing each side with it tells an addition from a removal.
import type { Meta, ProgressEntry, Rating, Video } from '$lib/types'
import { kept, KEPT, parts } from './progress'
import { isAnimeId, picture } from './protocol'

const DAY = 24 * 3600 * 1000 // ms
/** Simkl forgets where a video was paused after a week, on a free account. */
const PAUSE_KEPT = 7 * DAY
const SAME = 1 // point of percentage: below, it is the same place in the video
const BATCH = 50 // titles per request
/** How Simkl writes "watched, but nobody knows when". */
const NO_DATE = '1970-01-01T00:00:01Z'
const PLANNED = 'plantowatch'
const DROPPED = 'dropped'
const HOLD = 'hold'
const LIST = 'list:'
const DROP = 'drop:'

/* --- Answers of Simkl --- */

type Kind = 'shows' | 'movies' | 'anime'
type Ids = Partial<Record<'simkl' | 'imdb' | 'kitsu', string | number>>
interface RemoteTitle {
  title?: string
  year?: number
  poster?: string
  anime_type?: string
  ids?: Ids
}
interface RemoteEpisode {
  number: number
  title?: string
  watched_at?: string | null
  tvdb?: { season?: number; episode?: number }
}
interface Item {
  status?: string
  last_watched_at?: string | null
  user_rating?: number | null
  user_rated_at?: string | null
  watched_episodes_count?: number
  anime_type?: string
  show?: RemoteTitle
  movie?: RemoteTitle
  anime?: RemoteTitle
  seasons?: { number: number; episodes?: RemoteEpisode[] }[]
}
export type Library = Partial<Record<Kind, Item[]>>
export interface Session {
  id: number
  progress: number
  paused_at: string
  episode?: { season?: number; number?: number; title?: string; tvdb_season?: number; tvdb_number?: number }
  show?: RemoteTitle
  movie?: RemoteTitle
  anime?: RemoteTitle
}
/** When each thing changed for the last time. */
export type Activities = { all?: string } & Partial<Record<'tv_shows' | 'anime' | 'movies', Record<string, string | null>>>

/* --- What is kept --- */

interface Title {
  /** Ids the app may know it by, the preferred one first. */
  names: string[]
  status?: string
  movie: boolean
  /** What was seen of it, written like `app.seen`. */
  seen: string[]
  rating?: number
}
export interface Known {
  activities?: Activities
  /** By id of Simkl. */
  titles: Record<string, Title>
  /** Sent, but not received back yet: ids of `app.seen`, those of the list to watch after `list:`, and those given up on after `drop:`. */
  sent: string[]
  /** Series taken out of "Continue watching" by hand, not sent yet. */
  shelved?: string[]
  /** Paused videos, by id. `share`: how far, in %. */
  paused: Record<string, { share: number; id?: number }>
  /** By id of `app.ratings`. */
  ratings: Record<string, number>
}
export const NOTHING_KNOWN: Known = { titles: {}, sent: [], paused: {}, ratings: {} }

export interface Local {
  progress: ProgressEntry[]
  seen: string[]
  watchlist: Meta[]
  dropped: Meta[]
  ratings: Rating[]
}
interface Both {
  local: Local
  known: Known
}

/* --- Ids --- */

/** `tt1`, `tt1:2:3`, `kitsu:1` or `kitsu:1:2`. Nothing for those Simkl cannot know. */
function parse(id: string) {
  const [, title, season, episode] =
    id.match(/^(tt\d+)(?::(\d+):(\d+))?$/) ?? id.match(/^((?:kitsu|mal|anilist|anidb):\d+)()(?::(\d+))?$/) ?? []
  if (!title) return
  const [service, number] = isAnimeId(title) ? title.split(':') : ['imdb', title]
  return { title, ids: { [service]: number }, season: Number(season), episode: episode === undefined ? undefined : Number(episode) }
}

/** Without the ids Simkl cannot know, and those of the series: they only tell that every episode was seen. */
function sendable(ids: string[]) {
  const series = new Set(ids.flatMap((id) => (parse(id)?.episode === undefined ? [] : parse(id)!.title)))
  return ids.filter((id) => parse(id) && !series.has(id))
}

/** The same episode for the page of IMDb and for that of Kitsu, where each season is a title of its own. */
function episodeOf(
  ids: Ids,
  anime: boolean,
  season: number | undefined,
  episode: number | undefined,
  tvdb?: { season?: number; episode?: number },
) {
  const place = anime ? tvdb : { season, episode }
  const found: Video[] = []
  if (ids.imdb && place?.season != null && place.episode != null)
    found.push({ id: `${ids.imdb}:${place.season}:${place.episode}`, season: place.season, episode: place.episode })
  if (anime && ids.kitsu && season !== 0 && episode != null) found.push({ id: `kitsu:${ids.kitsu}:${episode}`, season: 1, episode })
  return found
}

function describe(title: RemoteTitle, kind: Kind, type = title.anime_type) {
  const { imdb, kitsu } = title.ids ?? {}
  const movie = kind === 'movies' || type === 'movie'
  const names = [imdb, kitsu && `kitsu:${kitsu}`].filter((id): id is string => !!id && !!parse(String(id)))
  if (type === 'special' || type === 'ova') names.reverse() // they share the IMDb id of their series
  const [id] = names
  const meta: Meta = {
    ...{ id, type: movie ? 'movie' : 'series', name: title.title ?? '' },
    ...(imdb && id === imdb ? { poster: picture('poster/small', id) } : poster(title.poster)),
    ...(title.year ? { releaseInfo: String(title.year) } : {}),
  }
  return { names, movie, meta }
}
const poster = (path?: string) =>
  path && /^[\w/]+$/.test(path) ? { poster: `https://wsrv.nl/?url=https://simkl.in/posters/${path}_m.webp` } : {}

/* --- From Simkl --- */

const without = <T>(list: T[], gone: Iterable<T>) => {
  const set = new Set(gone)
  return set.size ? list.filter((x) => !set.has(x)) : list
}
const time = (date?: string | null) => Date.parse(date ?? '') || 0

/** Not seen anymore: nor is the whole title. */
const unsee = (seen: string[], gone: string[]) => without(seen, [...gone, ...gone.flatMap((id) => parse(id)?.title ?? [])])

/** The titles that changed on Simkl. */
export function applyLibrary({ local, known }: Both, library: Library, now = Date.now()): Both {
  let { progress, seen, watchlist, dropped } = local
  let { sent } = known
  const first = !known.activities
  const titles = { ...known.titles }
  const followed: ProgressEntry[] = []
  for (const kind of ['shows', 'movies', 'anime'] as const)
    for (const item of library[kind] ?? []) {
      const title = item.movie ?? item.show ?? item.anime
      if (!title?.ids?.simkl) continue
      const { names, movie, meta } = describe(title, kind, item.anime_type)
      const { status } = item
      const before = titles[title.ids.simkl]
      const episodes = movie
        ? []
        : (item.seasons ?? []).flatMap(({ number, episodes = [] }) =>
            episodes
              .filter((e) => e.watched_at)
              .map((e) => ({ at: time(e.watched_at), videos: episodeOf(title.ids!, kind === 'anime', number, e.number, e.tvdb) })),
          )
      const ids = episodes.flatMap((e) => e.videos.map((v) => v.id))
      if (status === 'completed') ids.push(...(movie ? names : kind === 'shows' ? names.slice(0, 1) : names.filter(isAnimeId)))
      // Fewer episodes than announced: the answer does not hold them all, the others are not taken away.
      else if (episodes.length < (item.watched_episodes_count ?? 0)) ids.push(...(before?.seen ?? []))
      if (status === 'completed' && !movie && !episodes.length) ids.push(...(before?.seen ?? []))

      const there = [...new Set(ids)]
      const added = without(there, [...(before?.seen ?? []), ...sent])
      const fresh = without(added, seen)
      seen = [...unsee(seen, without(before?.seen ?? [], there)), ...fresh]
      titles[title.ids.simkl] = { names, movie, seen: there, status, rating: before?.rating }

      const listed = watchlist.some((m) => names.includes(m.id))
      const wasSent = names.some((id) => sent.includes(LIST + id))
      if (status === PLANNED && before?.status !== PLANNED && meta.id && !listed && !wasSent) watchlist = [meta, ...watchlist]
      if (before?.status === PLANNED && (status === HOLD || status === DROPPED)) watchlist = watchlist.filter((m) => !names.includes(m.id))
      // Taken out on another device. One that was started follows its place instead, in `applySessions`.
      if (before?.status === 'watching' && status === HOLD) progress = progress.filter((e) => e.pos || !names.includes(e.meta.id))
      if (before?.status === DROPPED && status !== DROPPED) dropped = dropped.filter((m) => !names.includes(m.id))
      if (status === DROPPED && before?.status !== DROPPED && meta.id) {
        const open = progress.some((e) => names.includes(e.meta.id))
        const known = dropped.some((m) => names.includes(m.id)) || names.some((id) => sent.includes(DROP + id))
        // The first time, one that is being watched here was started again since.
        if (!known && !(first && open)) {
          dropped = [meta, ...dropped]
          progress = progress.filter((e) => !names.includes(e.meta.id))
        }
      }
      sent = without(sent, [...there, ...names.flatMap((id) => [LIST + id, DROP + id])])

      // What was watched elsewhere moves "Continue watching" along.
      const entry = progress.find((e) => names.includes(e.meta.id))
      // Connected again: what was already seen here has its next episode too.
      const news = first && !entry && !dropped.some((m) => names.includes(m.id)) ? there : fresh
      if (!news.length) continue
      if (entry && !entry.waiting && !news.includes(entry.video.id)) continue
      if (entry) progress = progress.filter((e) => e !== entry)
      if (movie || status !== 'watching') continue
      const page = entry?.meta ?? meta
      const last = episodes
        .flatMap((e) => e.videos.filter((v) => news.includes(v.id) && parse(v.id)!.title === page.id).map((video) => ({ at: e.at, video })))
        .sort((a, b) => b.at - a.at || b.video.season! - a.video.season! || b.video.episode! - a.video.episode!)[0]
      // Hidden until its episodes are read, which gives the next one.
      if (last) followed.push({ meta: page, video: last.video, pos: 0, dur: 0, at: last.at, source: entry?.source, waiting: now })
      else if (entry) progress = [...progress, entry]
    }
  // The most recent ones, when there is not room for all.
  const room = Math.max(0, KEPT - progress.filter((e) => e.waiting).length)
  progress = kept([...progress, ...followed.sort((a, b) => b.at - a.at).slice(0, room)])
  return { local: { ...local, progress, seen, watchlist, dropped }, known: { ...known, titles, sent } }
}

/** The ratings of titles received before. The most recent one wins. */
export function applyRatings({ local, known }: Both, library: Library): Both {
  let { ratings } = local
  const titles = { ...known.titles }
  const both = { ...known.ratings }
  for (const item of Object.values(library).flat()) {
    const simkl = (item.movie ?? item.show ?? item.anime)?.ids?.simkl
    const title = simkl && titles[simkl]
    const theirs = item.user_rating ?? undefined
    if (!title || !title.names.length || theirs === title.rating) continue
    titles[simkl] = { ...title, rating: theirs }
    const mine = ratings.find((r) => title.names.includes(r.id))
    const id = mine?.id ?? title.names.find((name) => name in both) ?? title.names[0]
    const at = time(item.user_rated_at)
    // Changed or taken away here since: this device tells Simkl.
    if (!mine && theirs && theirs === both[id]) continue
    if (mine && mine.rating !== theirs && mine.rating !== both[id] && (!theirs || mine.at > at)) continue
    if (mine?.rating !== theirs) {
      ratings = ratings.filter((r) => r !== mine)
      if (theirs) ratings = [{ id, type: title.movie ? 'movie' : 'series', rating: theirs, at }, ...ratings]
    }
    if (theirs) both[id] = theirs
    else delete both[id]
  }
  return { local: { ...local, ratings }, known: { ...known, titles, ratings: both } }
}

/** The titles that are not on Simkl anymore. `library`: all those that are. */
export function applyRemovals({ local, known }: Both, library: Library): Both {
  const there = new Set(Object.values(library).flatMap((items) => items.map((i) => String((i.movie ?? i.show ?? i.anime)?.ids?.simkl))))
  const gone = Object.entries(known.titles).filter(([id]) => !there.has(id))
  const names = gone.flatMap(([, title]) => title.names)
  return {
    local: {
      ...local,
      seen: unsee(
        local.seen,
        gone.flatMap(([, title]) => title.seen),
      ),
      watchlist: local.watchlist.filter((m) => !names.includes(m.id)),
      dropped: local.dropped.filter((m) => !names.includes(m.id)),
      ratings: local.ratings.filter((r) => !names.includes(r.id)),
    },
    known: {
      ...known,
      ratings: Object.fromEntries(Object.entries(known.ratings).filter(([id]) => !names.includes(id))),
      titles: Object.fromEntries(Object.entries(known.titles).filter(([id]) => there.has(id))),
    },
  }
}

type Place = Pick<ProgressEntry, 'video' | 'pos' | 'dur'>
const shareOf = (e: Place) => (e.dur > 0 ? (100 * e.pos) / e.dur : 0)
const isSame = (a: number, b: number) => Math.abs(a - b) < SAME

/** `sessions`: all the paused videos. The most recent place wins. */
export function applySessions({ local, known }: Both, sessions: Session[], now = Date.now()): Both {
  let { progress } = local
  const paused: Known['paused'] = {}
  for (const s of sessions.toSorted((a, b) => time(a.paused_at) - time(b.paused_at))) {
    const title = s.movie ?? s.show ?? s.anime
    if (!title) continue
    const { names, movie, meta } = describe(title, s.movie ? 'movies' : s.anime ? 'anime' : 'shows')
    const { season, number, title: name, tvdb_season, tvdb_number } = s.episode ?? {}
    const videos: Video[] = movie
      ? names.map((id) => ({ id }))
      : episodeOf(title.ids ?? {}, !!s.anime, season, number, { season: tvdb_season, episode: tvdb_number })
    const pageOf = (v: Video) => parse(v.id)!.title
    const video =
      videos.find((v) => progress.some((e) => e.meta.id === pageOf(v))) ?? videos.find((v) => pageOf(v) === meta.id) ?? videos[0]
    if (!video) continue
    paused[video.id] = { share: s.progress, id: s.id }
    const before = known.paused[video.id]
    if (before && isSame(before.share, s.progress)) continue
    const entry = progress.find((e) => e.meta.id === pageOf(video))
    const at = time(s.paused_at)
    if (entry && (entry.at >= at || (entry.video.id === video.id && isSame(shareOf(entry), s.progress)))) continue
    const placed: ProgressEntry = {
      meta: entry?.meta ?? { ...meta, id: pageOf(video) },
      video: { ...video, ...(name ? { name } : {}) },
      ...{ pos: s.progress, dur: 100, percent: true, at },
    }
    progress = [placed, ...progress.filter((e) => e !== entry)]
  }
  // Finished or removed on another device. After a week it is Simkl that forgets, and this device goes on.
  const gone = Object.entries(known.paused).filter(([video, p]) => p.id && !paused[video])
  progress = progress.filter(
    (e) => !gone.some(([video, p]) => e.video.id === video && isSame(shareOf(e), p.share) && now - e.at < PAUSE_KEPT),
  )
  const running = progress.filter((e) => !e.waiting).sort((a, b) => b.at - a.at)
  return { local: { ...local, progress: kept([...running, ...progress.filter((e) => e.waiting)]) }, known: { ...known, paused } }
}

/* --- To Simkl --- */

/** What this device changed since the last time. */
export function changes(local: Local, known: Known, now = Date.now()) {
  const { progress, seen, watchlist, dropped, ratings } = local
  const titles = Object.entries(known.titles)
  const there = [...titles.flatMap(([, title]) => title.seen), ...known.sent.filter((id) => parse(id))]
  const names = new Set(titles.flatMap(([, title]) => title.names))
  const listed = new Set(watchlist.map((m) => m.id))
  const given = new Set(dropped.map((m) => m.id)) // given up on
  const gone = titles.filter(([, title]) => title.status === DROPPED)
  const open = new Set(progress.map((e) => e.meta.id)) // started again since
  const begun = new Set(seen.flatMap((id) => parse(id)?.title ?? []))
  return {
    watched: without(sendable(seen), there),
    unwatched: without(sendable([...new Set(there)]), seen),
    // Never a title it already has: one being watched would go back to those to watch.
    planned: watchlist.filter((m) => parse(m.id) && !names.has(m.id) && !begun.has(m.id) && !known.sent.includes(LIST + m.id)),
    unplanned: titles
      .filter(([, title]) => title.status === PLANNED && title.names.length && !title.names.some((id) => listed.has(id) || given.has(id)))
      .map(([id]) => id),
    // A movie seen before would no longer count as seen.
    dropped: dropped.filter(
      (m) =>
        parse(m.id) && !seen.includes(m.id) && !known.sent.includes(DROP + m.id) && !gone.some(([, title]) => title.names.includes(m.id)),
    ),
    // `listed`: to watch later. Otherwise it is being watched, which Simkl does not have for a movie.
    resumed: gone.flatMap(([id, { names, movie }]) => {
      const later = names.some((name) => listed.has(name))
      return names.length && !names.some((name) => given.has(name)) && (later || !movie)
        ? [{ id, movie, status: later ? PLANNED : 'watching' }]
        : []
    }),
    shelved: titles
      .filter(
        ([, { status, names }]) =>
          status === 'watching' &&
          names.some((name) => known.shelved?.includes(name)) &&
          !names.some((name) => open.has(name) || given.has(name)),
      )
      .map(([id]) => ({ id, movie: false, status: HOLD })),
    rated: ratings.filter((r) => parse(r.id) && known.ratings[r.id] !== r.rating),
    unrated: Object.keys(known.ratings).filter((id) => !ratings.some((r) => r.id === id)),
    paused: progress.filter((e) => {
      const share = shareOf(e)
      const before = known.paused[e.video.id]
      if (e.percent || e.waiting || !share || now - e.at > PAUSE_KEPT || !parse(e.video.id)) return false
      return !before || !isSame(before.share, share)
    }),
    ended: Object.entries(known.paused).flatMap(([video, { id }]) =>
      id && !progress.some((e) => e.video.id === video) ? [{ video, id }] : [],
    ),
  }
}
export type Changes = ReturnType<typeof changes>
export const isEmpty = (c: Changes) => Object.values(c).every((list) => !list.length)

export const batches = <T>(list: T[]) => parts(list, BATCH)

// Map.groupBy needs a more recent browser than the oldest one supported (vite.config.ts).
function groups<T>(list: T[], key: (item: T) => unknown) {
  const found = new Map<unknown, T[]>()
  for (const item of list) {
    const group = found.get(key(item))
    if (group) group.push(item)
    else found.set(key(item), [item])
  }
  return [...found.values()]
}

/** `ids` of one or several titles, without cutting one in two. */
export const byTitle = (ids: string[]) => batches(groups(ids, (id) => parse(id)!.title)).map((group) => group.flat())

/** `undated`: they were seen some day, not now. */
export function historyBody(ids: string[], undated = false) {
  const date = undated ? { watched_at: NO_DATE } : {}
  const body: Record<Kind, object[]> = { shows: [], movies: [], anime: [] }
  for (const videos of groups(
    ids.map((id) => parse(id)!),
    (v) => v.title,
  )) {
    const [{ ids, title }] = videos
    const numbered = (list: typeof videos) => list.map((v) => ({ number: v.episode ?? 1, ...date }))
    if (isAnimeId(title)) body.anime.push({ ids, episodes: numbered(videos) })
    else if (videos[0].episode === undefined) body.movies.push({ ids, ...date })
    else {
      const seasons = groups(videos, (v) => v.season).map((list) => ({ number: list[0].season, episodes: numbered(list) }))
      body.shows.push({ ids, use_tvdb_anime_seasons: true, seasons })
    }
  }
  return body
}

const kindOf = (id: string, type: string): Kind => (isAnimeId(id) ? 'anime' : type === 'movie' ? 'movies' : 'shows')

/** Puts titles in one of the lists of Simkl. */
export function listBody(metas: Meta[], to: 'plantowatch' | 'dropped') {
  const body: Record<Kind, object[]> = { shows: [], movies: [], anime: [] }
  for (const { id, type } of metas) body[kindOf(id, type)].push({ to, ids: parse(id)!.ids })
  return body
}

export function resumedBody(titles: Changes['resumed']) {
  const pick = (movie: boolean) =>
    titles.filter((x) => x.movie === movie).map(({ id, status }) => ({ to: status, ids: { simkl: Number(id) } }))
  return { movies: pick(true), shows: pick(false) }
}

export function ratingBody(ratings: Rating[]) {
  const body: Record<Kind, object[]> = { shows: [], movies: [], anime: [] }
  for (const { id, type, rating, at } of ratings)
    body[kindOf(id, type)].push({ rating, rated_at: new Date(at).toISOString(), ids: parse(id)!.ids })
  return body
}

export function unratedBody(ids: string[], known: Known) {
  const movies = new Set(Object.values(known.titles).flatMap((title) => (title.movie ? title.names : [])))
  const pick = (movie: boolean) => ids.filter((id) => movies.has(id) === movie).map((id) => ({ ids: parse(id)!.ids }))
  return { movies: pick(true), shows: pick(false) }
}

/** `ids`: those of Simkl. Without episodes, the whole title leaves the library: only for one that was never started. */
export function removeBody(ids: string[], known: Known) {
  const pick = (movie: boolean) => ids.filter((id) => known.titles[id].movie === movie).map((id) => ({ ids: { simkl: Number(id) } }))
  return { movies: pick(true), shows: pick(false) }
}

/** Ids of the title of a page or of a video, as Simkl names them. */
export const idsOf = (id: string) => parse(id)?.ids

/** Simkl can have this video. */
export const isKnown = (id: string) => !!parse(id)

/** Where a video is, when it starts or stops. */
export function placeBody(entry: Place) {
  const { title, ids, season, episode } = parse(entry.video.id)!
  const progress = Math.round(shareOf(entry) * 100) / 100
  if (isAnimeId(title)) return { progress, anime: { ids }, episode: { number: episode ?? 1 } }
  return episode === undefined ? { progress, movie: { ids } } : { progress, show: { ids }, episode: { season, number: episode } }
}

/* --- Once sent --- */

export const sentIds = (known: Known, ids: string[]): Known => ({ ...known, sent: [...known.sent, ...ids] })
export const sentPlans = (known: Known, metas: Meta[]) =>
  sentIds(
    known,
    metas.map((m) => LIST + m.id),
  )
export const sentDrops = (known: Known, metas: Meta[]) =>
  sentIds(
    known,
    metas.map((m) => DROP + m.id),
  )
export const sentResumed = (known: Known, titles: Changes['resumed']): Known => ({
  ...known,
  titles: { ...known.titles, ...Object.fromEntries(titles.map(({ id, status }) => [id, { ...known.titles[id], status }])) },
})
/** Taken out of "Continue watching". */
export const shelve = (known: Known, ids: string[]): Known => ({ ...known, shelved: [...new Set([...(known.shelved ?? []), ...ids])] })
/** Back in it: no longer to be put on hold. */
export const unshelve = (known: Known, progress: ProgressEntry[]): Known => ({
  ...known,
  shelved: without(
    known.shelved ?? [],
    Object.values(known.titles)
      .flatMap(({ names, status }) => (status === HOLD ? names : []))
      .concat(progress.map((e) => e.meta.id)),
  ),
})
export const sentRatings = (known: Known, ratings: Rating[]): Known => ({
  ...known,
  ratings: { ...known.ratings, ...Object.fromEntries(ratings.map((r) => [r.id, r.rating])) },
})
export const removedRatings = (known: Known, ids: string[]): Known => ({
  ...known,
  ratings: Object.fromEntries(Object.entries(known.ratings).filter(([id]) => !ids.includes(id))),
})
export const sentPause = (known: Known, entry: ProgressEntry, id?: number): Known => ({
  ...known,
  paused: { ...known.paused, [entry.video.id]: { share: shareOf(entry), id } },
})
export const removedPause = (known: Known, video: string): Known => ({
  ...known,
  paused: Object.fromEntries(Object.entries(known.paused).filter(([id]) => id !== video)),
})
export const removedIds = (known: Known, ids: string[]): Known => ({
  ...known,
  sent: without(known.sent, ids),
  titles: Object.fromEntries(Object.entries(known.titles).map(([id, title]) => [id, { ...title, seen: without(title.seen, ids) }])),
})
export const removedPlans = (known: Known, ids: string[]): Known => ({
  ...known,
  titles: Object.fromEntries(Object.entries(known.titles).filter(([id]) => !ids.includes(id))),
})

/* --- What to ask --- */

const LISTS = ['watching', PLANNED, HOLD, 'completed', 'dropped']
/** What moved on Simkl since the last time. */
export function moved(before: Activities | undefined, now: Activities) {
  const has = (keys: string[]) =>
    (['tv_shows', 'anime', 'movies'] as const).some((kind) => keys.some((key) => before?.[kind]?.[key] !== now[kind]?.[key]))
  return {
    lists: has(LISTS),
    removed: !!before && has(['removed_from_list']),
    rated: !!before && has(['rated_at']),
    paused: has(['playback']),
  }
}
