// Everything asked to the addons, and to the public databases that complete them.
import { platform } from '$lib/platform'
import { t } from '$lib/i18n'
import { fromTheIntroDB } from '$lib/player/segments'
import { isFilmed, isLink, isWebReady, rank, trailerId } from '$lib/player/streams'
import type {
  AnimeInfo,
  Catalog,
  CatalogView,
  EpisodeInfo,
  Manifest,
  ManifestCatalog,
  Meta,
  Screen,
  Segment,
  Stream,
  StreamResult,
  Subtitle,
  TitleInfo,
  Video,
} from '$lib/types'
import { getJson, isHttp } from '$lib/utils/http'
import {
  extraNames,
  imdbId,
  isAnimeId,
  pressRatings,
  requiredExtras,
  resourceUrl,
  supports,
  trailerLinks,
  wholeSeries,
} from '$lib/utils/protocol'
import { addRecent, mergeResults, plain, realFirst } from '$lib/utils/search'
import { seasonOrder } from '$lib/utils/progress'
import { active } from './addons.svelte'
import { ANILIST, animeCatalogs, animeGenres, animeSearch, fetchAnimeInfo, fetchAnimeList, fetchPlatforms } from './anilist'
import { app, save } from './app.svelte'
import { CINEMETA, LIBRE_KEY, WATCHHUB } from './defaults'
import { fetchTitle, itemMetas, MDBLIST, mdblists, type Item } from './mdblist'
import { COLLECTION, fetchCollection, fetchStills, fetchTitle as tmdbTitle, fetchTitles, genreNames, TMDB, tmdbCatalogs } from './tmdb'

const WIKIDATA = 'https://query.wikidata.org/sparql?format=json&query='
const TYPES: Record<string, string> = { movie: t('Movies'), series: t('Series'), anime: t('Anime') }

// Catalogs that can be shown with exactly the given parameters (none, search or genre). Those of anime come from AniList too.
// With a TMDB key, those of TMDB, in the language of the app, replace those of Cinemeta; the search stays with the addons.
export function catalogs(type?: string, extra?: Record<string, string>): Catalog[] {
  const given = Object.keys(extra ?? {})
  const { tmdb } = app.prefs
  const translated = tmdb && !extra?.search ? tmdbCatalogs(tmdb, type, extra?.genre) : []
  const anime = (type === 'anime' || !type) && !extra?.search ? animeCatalogs(extra?.genre) : []
  const addons = active().filter((a) => !translated.length || a.base !== CINEMETA)
  const own = addons.flatMap(({ base, manifest }) =>
    (manifest.catalogs ?? [])
      .filter(
        (c) =>
          (type ? c.type === type : TYPES[c.type]) &&
          requiredExtras(c).every((r) => given.includes(r)) &&
          given.every((g) => extraNames(c).includes(g)) &&
          (!extra?.genre || (genresOf(c)?.includes(extra.genre) ?? true)),
      )
      .map((c) => ({
        type: c.type,
        searchable: extraNames(c).includes('search'),
        addon: manifest.name,
        key: `${base}|${c.type}|${c.id}`,
        title: c.name === manifest.name ? t(c.name) : `${t(c.name ?? manifest.name)} · ${TYPES[c.type]}`,
        url: resourceUrl(base, 'catalog', c.type, c.id, extra),
        ranked: c.id === 'top' && !extra,
        page: extraNames(c).includes('skip')
          ? (skip: number) => resourceUrl(base, 'catalog', c.type, c.id, { ...extra, skip: String(skip) })
          : undefined,
      })),
  )
  return [...translated, ...anime, ...own]
}

const OWN = 'own:'
/** The lists the user fills from the page of a title. */
export const isOwn = (c: Catalog) => c.url.startsWith(OWN)
// The address changes with the list, for the rows to show it again.
const ownLists = (): Catalog[] =>
  (['watchlist', 'liked'] as const).map((list) => ({
    ...{ key: `${OWN}${list}`, title: list === 'liked' ? t('Liked') : t('My list'), addon: 'Poplaxy', searchable: true },
    url: `${OWN}${list}|${app[list].map((m) => m.id).join()}`,
  }))

/** Everything a screen can show, the lists of MDBList included. */
export function available(screen: Screen): Catalog[] {
  const { mdblist, mdblistOwn } = app.prefs
  const type = screen === 'home' ? undefined : screen
  const lists = mdblist ? mdblists(mdblist, mdblistOwn) : []
  const all = [...catalogs(type), ...lists.filter((c) => !type || c.type === type)]
  return type ? all : all.toSpliced(all.findIndex((c) => byDefault(c, 'home')) + 1, 0, ...ownLists()) // the first row stays that of the featured titles
}

/** What a screen shows until it is changed: the list to watch but no other, the anime in their own tab, and there AniList alone, the addons have the same. */
const byDefault = (c: Catalog, screen: Screen) =>
  !c.list &&
  c.key !== `${OWN}liked` &&
  (c.type === 'anime' ? screen === 'anime' && c.addon === 'AniList' : screen !== 'home' || c.key !== LIBRE_KEY)

export function shown(c: Catalog, screen: Screen) {
  const { added, hidden } = app.prefs.screens?.[screen] ?? {}
  return !!added?.includes(c.key) || (byDefault(c, screen) && !hidden?.includes(c.key))
}

/** The catalogs of a screen in the order chosen in the settings, the new ones last. */
export function rowsOf(screen: Screen) {
  const order = app.prefs.screens?.[screen]?.order ?? []
  const place = (c: Catalog) => (order.includes(c.key) ? order.indexOf(c.key) : order.length + Number(c.key === LIBRE_KEY))
  return available(screen)
    .filter((c) => shown(c, screen))
    .toSorted((a, b) => place(a) - place(b))
}

export const genres = (type: string) => (type === 'anime' ? animeGenres : app.prefs.tmdb ? genreNames(type) : addonGenres(type))

const genresOf = (c: ManifestCatalog) => c.extra?.find((e) => e.name === 'genre')?.options ?? c.genres

const addonGenres = (type: string) => [
  ...new Set(
    active()
      .flatMap((a) => a.manifest.catalogs ?? [])
      .filter((c) => c.type === type && c.id === 'top')
      .flatMap((c) => genresOf(c) ?? []),
  ),
]

// What the id of a catalog says of its order: the protocol has nothing for it.
const SORTS = { popular: /pop|top$/i, rated: /rat(ed|ing)/i, new: /new|recent/i }
export type Sort = keyof typeof SORTS
export const sorts = Object.keys(SORTS) as Sort[]

/** The catalogs that together answer these filters, maybe none. */
export function browse(type: string | undefined, genre: string | undefined, sort: Sort): Catalog[] {
  const { tmdb } = app.prefs
  return (type ? [type] : ['movie', 'series']).flatMap((one) => {
    if (genre && !genres(one).includes(genre)) return []
    const all =
      one === 'anime'
        ? animeCatalogs(genre ?? '')
        : tmdb
          ? tmdbCatalogs(tmdb, one, genre ?? '')
          : catalogs(one, genre ? { genre } : undefined)
    const found = all.filter((c) => SORTS[sort].test(c.key.split('|').at(-1)!))
    return found.length || sort !== 'popular' ? found : all.slice(0, 1)
  })
}

const knowsImdb = () => active().some((a) => supports(a.manifest, 'meta', 'series', 'tt1'))
const knowsKitsu = () => active().some((a) => supports(a.manifest, 'meta', 'series', 'kitsu:1'))

const cache = new Map<string, Promise<Meta[]>>()
export function fetchCatalog(url: string) {
  if (url.startsWith(OWN)) return Promise.resolve([...app[url.startsWith(`${OWN}liked`) ? 'liked' : 'watchlist']])
  let request = cache.get(url)
  if (!request) {
    request = url.startsWith(COLLECTION)
      ? fetchCollection(url)
      : url.startsWith(TMDB)
        ? fetchTitles(url)
        : url.startsWith(MDBLIST)
          ? getJson<Item[]>(url).then(itemMetas)
          : url.startsWith(ANILIST)
            ? fetchAnimeList(url, knowsKitsu())
            : getJson<{ metas?: Meta[] }>(url).then(({ metas = [] }) => (knowsImdb() ? metas.map(wholeSeries) : metas))
    request.catch(() => cache.delete(url))
    cache.set(url, request)
  }
  return request
}

// Cinemeta gives the address of a poster even when there is none. The ones that load are then ready to be shown.
const POSTER_WAIT = 1000 // ms, then the poster is trusted
const hasPoster = ({ poster }: Meta) =>
  new Promise<boolean>((done) => {
    if (!poster) return done(false)
    const image = new Image()
    image.onload = () => done(true)
    image.onerror = () => done(false)
    setTimeout(() => done(true), POSTER_WAIT)
    image.src = poster
  })

const PICTURED = 24 // titles
/** Titles of the home page that have a picture; none without a network. */
export async function pictured() {
  const rows = rowsOf('home').filter((c) => !isOwn(c))
  const lists = await Promise.all(rows.slice(0, 3).map((c) => fetchCatalog(c.url).catch(() => [])))
  return mergeResults(lists, '')
    .filter((m) => m.background)
    .slice(0, PICTURED)
}

/** Everywhere, or only in the catalogs of a type. */
export async function search(query: string, type?: string) {
  const own = [...catalogs(type), ...rowsOf('home').filter((c) => c.list && (!type || c.type === type))]
    .filter((c) => !c.searchable)
    .map((c) => fetchCatalog(c.url).then((list) => list.filter((m) => plain(m.name).includes(plain(query)))))
  // AniList would mix loosely related anime with the other titles.
  const anime = type === 'anime' ? [fetchCatalog(animeSearch(query))] : []
  const found = await Promise.allSettled([...catalogs(type, { search: query }).map((c) => fetchCatalog(c.url)), ...anime, ...own])
  if (found.length && found.every((r) => r.status === 'rejected')) throw new Error('Search failed, check the connection')
  const merged = mergeResults(
    found.map((r) => (r.status === 'fulfilled' ? r.value : [])),
    query,
  )
  return realFirst(await Promise.all(merged.map(async (meta) => ({ meta, poster: await hasPoster(meta) }))))
}

/** Without a query, forgets them all. */
export function setRecent(query?: string) {
  app.searches = query ? addRecent(app.searches, query) : []
  save('searches', app.searches)
}

export async function fetchMeta(type: string, id: string) {
  // An addon with settings goes first: it answers in the language chosen there, Cinemeta only in English.
  const configurable = (a: { manifest: Manifest }) => Number(!!a.manifest.behaviorHints?.configurable)
  for (const { base, manifest } of active().toSorted((a, b) => configurable(b) - configurable(a))) {
    if (!supports(manifest, 'meta', type, id)) continue
    const r = await getJson<{ meta?: Meta }>(resourceUrl(base, 'meta', type, id)).catch(() => null)
    // A trailer addon also answers "meta", but without the details.
    if (r?.meta && !(trailerLinks(r.meta).length && !r.meta.poster)) return r.meta
  }
  return null
}

/** Without the texts of the whole series on the page of one of its seasons. */
const ofSeason = (meta: Meta, info: TitleInfo): TitleInfo =>
  isAnimeId(meta.id) ? { ...info, name: undefined, description: undefined, tagline: undefined } : info

/** What MDBList adds with a key; without one, the ratings Wikidata has. */
export async function fetchExtras(meta: Meta): Promise<TitleInfo> {
  const imdb = imdbId(meta)
  if (!imdb) return {}
  const { mdblist } = app.prefs
  if (mdblist)
    return fetchTitle(meta.type, imdb, mdblist).then(
      (info) => ofSeason(meta, info),
      () => ({}),
    )
  const query = `SELECT ?by ?score WHERE { ?f wdt:P345 "${imdb}"; p:P444 ?s. ?s ps:P444 ?score; pq:P447 ?by. }`
  return getJson<Parameters<typeof pressRatings>[0]>(WIKIDATA + encodeURIComponent(query)).then(
    (r) => ({ ratings: pressRatings(r) }),
    () => ({}),
  )
}

const stories = new Map<string, Promise<AnimeInfo | undefined>>()
/** What AniList knows of an anime. Only asked for animation: the other titles are never sent. */
export async function fetchAnime(meta: Meta) {
  const kinds = [meta.genres ?? meta.genre ?? []].flat()
  if (!isAnimeId(meta.id) && !kinds.some((g) => ['Animation', 'Anime', t('Animation')].includes(g))) return
  let request = stories.get(meta.id)
  if (!request) {
    request = fetchAnimeInfo(meta.id, imdbId(meta), knowsKitsu())
    request.catch(() => stories.delete(meta.id))
    stories.set(meta.id, request)
  }
  return request.catch(() => undefined)
}

const credits = new Map<string, Promise<TitleInfo>>()
/** What TMDB adds; nothing without a key. Kept, since the featured titles come back in turn. */
export async function fetchCredits(meta: Meta): Promise<TitleInfo> {
  const imdb = imdbId(meta)
  const { tmdb } = app.prefs
  if (!imdb || !tmdb) return {}
  let request = credits.get(imdb)
  if (!request) {
    request = tmdbTitle(meta.type, imdb, tmdb)
    request.catch(() => credits.delete(imdb))
    credits.set(imdb, request)
  }
  return request.then(
    (info) => ofSeason(meta, info),
    () => ({}),
  )
}

/** What the addon does not say about the episodes of a season, by id. Nothing without a key of TMDB. */
export async function fetchEpisodes(meta: Meta, season: number): Promise<Record<string, EpisodeInfo>> {
  const imdb = imdbId(meta)
  const { tmdb } = app.prefs
  if (!imdb || !tmdb || isAnimeId(meta.id)) return {} // the page of an anime only holds one season: the places would be wrong
  return fetchStills(imdb, seasonOrder(meta.videos ?? []), season, tmdb).catch(() => ({}))
}

/** Titles already received, as a row can show them. */
export function rowOf(title: string, url: string, metas: Meta[]): CatalogView {
  cache.set(url, Promise.resolve(metas))
  return { title, url }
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
  return { asked: from.map((a) => a.base), answers: Promise.all(lists).then((all) => all.flat()) }
}

/** Trailers that play inside the app, best first. */
export const fetchTrailers = (type: string, id: string) => askAll('meta', type, id, (r: { meta?: Meta }) => trailerLinks(r.meta)).answers

/** `ontrailer`: gets the YouTube id of a trailer as soon as an addon gives one, without waiting for the others. */
export async function fetchStreams(type: string, id: string, ontrailer?: (youtube: string) => void): Promise<StreamResult> {
  const { asked, answers } = askAll('stream', type, id, (r: { streams?: Stream[] }, addon) => {
    const given = (r.streams ?? []).map((s) => ({ ...s, addon }))
    const trailer = given.map(trailerId).find(Boolean)
    if (trailer) ontrailer?.(trailer)
    return given.filter((s) => !trailerId(s))
  })
  // WatchHub only knows the ids of IMDb: AniList takes over for the others, as long as these links are wanted.
  const elsewhere = isAnimeId(id) && active().some((a) => a.base === WATCHHUB) ? fetchPlatforms(id).catch(() => []) : []
  const all = [...(await answers), ...(await elsewhere)].filter((s) => !isFilmed(s))
  const { maxQuality, version, criteria, audio, subs, sources = [] } = app.prefs
  // On Android TV the interface is drawn in 1080p even on a 4K TV: 4K has to be chosen in the settings.
  // A phone held upright is higher than a movie on it will ever be.
  const maxHeight = maxQuality || Math.round(Math.min(screen.width, screen.height) * devicePixelRatio)
  const numbers = isAnimeId(id) ? null : id.match(/:(\d+):(\d+)$/) // kitsu:12:3 has no season
  const episode: [number, number] | undefined = numbers ? [Number(numbers[1]), Number(numbers[2])] : undefined
  const streams = rank(all, { maxHeight, audio, subs, version, criteria, addons: sources, episode })
  // In a browser, the ones it can read go first; the others are still offered.
  if (!platform.nativePlayer) streams.sort((a, b) => Number(isWebReady(b)) - Number(isWebReady(a)))
  const links = all.filter(isLink)
  // WatchHub never has a video: alone, it must not hide that an addon with sources is missing.
  return { streams, links, skipped: all.length - streams.length - links.length, asked: asked.filter((base) => base !== WATCHHUB).length }
}

export async function fetchSubtitles(type: string, id: string, stream: Stream) {
  const found = await askAll('subtitles', type, id, (r: { subtitles?: Subtitle[] }, addon) =>
    (r.subtitles ?? []).map((s) => ({ ...s, addon })),
  ).answers
  return [...(stream.subtitles ?? []), ...found].filter((s) => isHttp(s.url))
}

// https://theintrodb.org: community database of intros, recaps and credits. 404 means unknown title.
// The duration, in seconds, picks the marks of the right cut (theatrical, extended…).
export async function fetchSegments(meta: Meta, video: Video, duration: number): Promise<Segment[]> {
  const imdb = imdbId(meta)
  if (!app.prefs.skip || !imdb) return []
  if (video.episode && !video.imdb && isAnimeId(meta.id)) return [] // its season on IMDb is unknown
  const { season, episode: number } = video.imdb ?? video
  const episode = number ? `&season=${season}&episode=${number}` : ''
  return getJson<Parameters<typeof fromTheIntroDB>[0]>(
    `https://api.theintrodb.org/v4/media?imdb_id=${imdb}${episode}&duration_ms=${Math.round(duration * 1000)}`,
  ).then(fromTheIntroDB, () => [])
}
