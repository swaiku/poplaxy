// Everything asked to the addons, and to the public databases that complete them.
import { platform } from '$lib/platform'
import { t } from '$lib/i18n'
import { fromTheIntroDB } from '$lib/player/segments'
import { isWebReady, rank } from '$lib/player/streams'
import type { Catalog, Meta, Ratings, Segment, Stream, StreamResult, Subtitle, Video } from '$lib/types'
import { getJson, isHttp } from '$lib/utils/http'
import { extraNames, pressRatings, requiredExtras, resourceUrl, supports, trailerLinks } from '$lib/utils/protocol'
import { addRecent, mergeResults, plain } from '$lib/utils/search'
import { active } from './addons.svelte'
import { app, save } from './app.svelte'

const TYPES: Record<string, string> = { movie: t('Movies'), series: t('Series') }

// Catalogs that can be shown with exactly the given parameters (none, search or genre).
export function catalogs(type?: string, extra?: Record<string, string>): Catalog[] {
  const given = Object.keys(extra ?? {})
  return active().flatMap(({ base, manifest }) =>
    (manifest.catalogs ?? [])
      .filter(
        (c) =>
          (type ? c.type === type : TYPES[c.type]) &&
          requiredExtras(c).every((r) => given.includes(r)) &&
          given.every((g) => extraNames(c).includes(g)),
      )
      .map((c) => ({
        searchable: extraNames(c).includes('search'),
        key: `${base}|${c.type}|${c.id}`,
        title: c.name === manifest.name ? t(c.name) : `${t(c.name ?? manifest.name)} · ${TYPES[c.type]}`,
        url: resourceUrl(base, 'catalog', c.type, c.id, extra),
      })),
  )
}

export const genres = (type: string) => [
  ...new Set(
    active()
      .flatMap((a) => a.manifest.catalogs ?? [])
      .filter((c) => c.type === type && c.id === 'top')
      .flatMap((c) => c.extra?.find((e) => e.name === 'genre')?.options ?? c.genres ?? []),
  ),
]

const cache = new Map<string, Promise<Meta[]>>()
export function fetchCatalog(url: string) {
  let request = cache.get(url)
  if (!request) {
    request = getJson<{ metas?: Meta[] }>(url).then((r) => r.metas ?? [])
    request.catch(() => cache.delete(url))
    cache.set(url, request)
  }
  return request
}

export async function search(query: string) {
  const own = catalogs()
    .filter((c) => !c.searchable)
    .map((c) => fetchCatalog(c.url).then((list) => list.filter((m) => plain(m.name).includes(plain(query)))))
  const found = await Promise.allSettled([...catalogs(undefined, { search: query }).map((c) => fetchCatalog(c.url)), ...own])
  if (found.length && found.every((r) => r.status === 'rejected')) throw new Error('Search failed, check the connection')
  return mergeResults(
    found.map((r) => (r.status === 'fulfilled' ? r.value : [])),
    query,
  )
}

/** Without a query, forgets them all. */
export function setRecent(query?: string) {
  app.searches = query ? addRecent(app.searches, query) : []
  save('searches', app.searches)
}

export async function fetchMeta(type: string, id: string) {
  for (const { base, manifest } of active()) {
    if (!supports(manifest, 'meta', type, id)) continue
    const r = await getJson<{ meta?: Meta }>(resourceUrl(base, 'meta', type, id)).catch(() => null)
    // A trailer addon also answers "meta", but without the details.
    if (r?.meta && !(trailerLinks(r.meta).length && !r.meta.poster)) return r.meta
  }
  return null
}

const imdbId = (meta: Meta) => (meta.imdb_id ?? meta.id).match(/^tt\d+/)?.[0]

/** Rotten Tomatoes and Metacritic, from Wikidata: no key, no account. */
export async function fetchRatings(meta: Meta): Promise<Ratings> {
  const imdb = imdbId(meta)
  if (!imdb) return {}
  const query = `SELECT ?by ?score WHERE { ?f wdt:P345 "${imdb}"; p:P444 ?s. ?s ps:P444 ?score; pq:P447 ?by. }`
  return getJson<Parameters<typeof pressRatings>[0]>(
    `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`,
  ).then(pressRatings, () => ({}))
}

/** Asks every addon that offers this resource; the ones that fail count as empty. */
function askAll<R, T>(resource: string, type: string, id: string, read: (answer: R, addon: string) => T[]) {
  const from = active().filter((a) => supports(a.manifest, resource, type, id))
  const lists = from.map(({ base, manifest }) =>
    getJson<R>(resourceUrl(base, resource, type, id)).then(
      (r) => read(r, manifest.name),
      () => [],
    ),
  )
  return { asked: from.length, answers: Promise.all(lists).then((all) => all.flat()) }
}

/** Trailers that play inside the app, best first. */
export const fetchTrailers = (type: string, id: string) => askAll('meta', type, id, (r: { meta?: Meta }) => trailerLinks(r.meta)).answers

export async function fetchStreams(type: string, id: string): Promise<StreamResult> {
  const { asked, answers } = askAll('stream', type, id, (r: { streams?: Stream[] }, addon) =>
    (r.streams ?? []).map((s) => ({ ...s, addon })),
  )
  const all = await answers
  // shortcut: on Android TV the interface is drawn in 1080p even on a 4K TV, add a quality setting to prefer 4K
  const streams = rank(all, Math.round(screen.height * devicePixelRatio), app.prefs.audio)
  // In a browser, the ones it can read go first; the others are still offered.
  if (!platform.nativePlayer) streams.sort((a, b) => Number(isWebReady(b)) - Number(isWebReady(a)))
  return { streams, skipped: all.length - streams.length, asked }
}

export async function fetchSubtitles(type: string, id: string, stream: Stream) {
  const found = await askAll('subtitles', type, id, (r: { subtitles?: Subtitle[] }) => r.subtitles ?? []).answers
  return [...(stream.subtitles ?? []), ...found].filter((s) => isHttp(s.url))
}

// https://theintrodb.org: community database of intros, recaps and credits. 404 means unknown title.
// The duration, in seconds, picks the marks of the right cut (theatrical, extended…).
export async function fetchSegments(meta: Meta, video: Video, duration: number): Promise<Segment[]> {
  const imdb = imdbId(meta)
  if (!app.prefs.skip || !imdb) return []
  const episode = video.episode ? `&season=${video.season}&episode=${video.episode}` : ''
  return getJson<Parameters<typeof fromTheIntroDB>[0]>(
    `https://api.theintrodb.org/v4/media?imdb_id=${imdb}${episode}&duration_ms=${Math.round(duration * 1000)}`,
  ).then(fromTheIntroDB, () => [])
}
