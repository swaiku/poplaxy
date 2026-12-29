// Catalogs, actors, texts and collections of The Movie Database, with the key the user gives in the settings.
import { locale, t } from '$lib/i18n'
import { countryName } from '$lib/i18n/format'
import type { Catalog, CatalogView, Episode, EpisodeInfo, Meta, TitleInfo } from '$lib/types'
import { getJson } from '$lib/utils/http'
import { once } from '$lib/utils/once'
import { picture } from '$lib/utils/protocol'

export const TMDB = 'https://api.themoviedb.org/3'
export const COLLECTION = `${TMDB}/collection/`

/** The key in what was pasted: TMDB also shows a long access token, which contains it. */
export function readKey(given: string) {
  try {
    if (given.startsWith('eyJ')) given = JSON.parse(atob(given.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).aud
  } catch {
    return
  }
  return /^[0-9a-f]{32}$/i.test(given) ? given : undefined
}

const address = (path: string, key: string, extra = '') => `${TMDB}/${path}?api_key=${key}&language=${locale}${extra}`

/** Fails when TMDB refuses the key. */
export const checkKey = (key: string) => getJson(address('configuration', key))

export interface Movie {
  id: number
  imdb_id?: string | null
  external_ids?: { imdb_id?: string | null }
  title: string
  original_title?: string
  original_language?: string
  genres?: { id: number }[]
  runtime?: number
  backdrop_path?: string | null
  overview?: string
  release_date?: string
  poster_path?: string | null
  belongs_to_collection?: { id: number } | null
  release_dates?: { results: { release_dates: { type: number; release_date: string }[] }[] }
}

interface Actor {
  id: number
  name: string
  profile_path?: string | null
  character?: string
  /** Of a series, the main one first. */
  roles?: { character?: string }[]
}
export interface Title extends Partial<Movie> {
  /** Of a series, instead of `title`, `original_title` and `release_date`. */
  name?: string
  original_name?: string
  first_air_date?: string
  tagline?: string
  origin_country?: string[]
  credits?: { cast: Actor[] }
  aggregate_credits?: { cast: Actor[] }
}

// Their numbers never change. Named here, since the home page needs them right away.
const GENRES: Record<string, [id: number, name: string][]> = {
  movie: [
    [28, t('Action')],
    [12, t('Adventure')],
    [16, t('Animation')],
    [35, t('Comedy')],
    [80, t('Crime')],
    [99, t('Documentary')],
    [18, t('Drama')],
    [10751, t('Family')],
    [14, t('Fantasy')],
    [36, t('History')],
    [27, t('Horror')],
    [10402, t('Music')],
    [9648, t('Mystery')],
    [10749, t('Romance')],
    [878, t('Science fiction')],
    [53, t('Thriller')],
    [10752, t('War')],
    [37, t('Western')],
  ],
  series: [
    [10759, t('Action & Adventure')],
    [16, t('Animation')],
    [35, t('Comedy')],
    [80, t('Crime')],
    [99, t('Documentary')],
    [18, t('Drama')],
    [10751, t('Family')],
    [10762, t('Kids')],
    [9648, t('Mystery')],
    [10764, t('Reality')],
    [10765, t('Sci-Fi & Fantasy')],
    [10768, t('War & Politics')],
    [37, t('Western')],
  ],
}
export const genreNames = (type: string) => (GENRES[type] ?? []).map(([, name]) => name)
const named = (type: string, genres: { id: number }[] = []) => {
  const found = genres.flatMap(({ id }) => GENRES[type]?.find((g) => g[0] === id)?.[1] ?? [])
  return found.length ? found : undefined
}

const MEDIA = [
  { type: 'movie', media: 'movie', label: t('Movies'), date: 'primary_release_date' },
  { type: 'series', media: 'tv', label: t('Series'), date: 'first_air_date' },
]

/** Of everything, or of a genre ('' for all of them, in the same orders); none for a genre TMDB does not have. */
export function tmdbCatalogs(key: string, only?: string, genre?: string): Catalog[] {
  return MEDIA.filter(({ type }) => !only || type === only).flatMap(({ type, media, label, date }) => {
    const make = (id: string, name: string, path: string, ranked: boolean, extra = ''): Catalog => {
      const url = address(path, key, extra)
      return {
        ...{ type, key: `tmdb|${type}|${id}`, title: `${name} · ${label}`, addon: 'TMDB', searchable: true, ranked, url },
        page: (_, pages) => `${url}&page=${pages + 1}`,
      }
    }
    if (genre === undefined)
      return [
        make('trending', t('Trending'), `trending/${media}/week`, true),
        make('popular', t('Popular'), `${media}/popular`, true),
        make('top_rated', t('Top rated'), `${media}/top_rated`, false),
      ]
    const id = GENRES[type].find(([, name]) => name === genre)?.[0]
    if (genre && !id) return []
    const discover = (order: string) => `${id ? `&with_genres=${id}` : ''}&sort_by=${order}`
    const today = new Date().toISOString().slice(0, 10)
    return [
      make('popular', t('Popular'), `discover/${media}`, false, discover('popularity.desc')),
      make('top_rated', t('Top rated'), `discover/${media}`, false, discover('vote_average.desc&vote_count.gte=300')), // enough votes to mean something
      make('new', t('New'), `discover/${media}`, false, discover(`${date}.desc&${date}.lte=${today}&vote_count.gte=10`)), // someone has seen it
    ]
  })
}

interface Listed {
  id: number
  /** Only in the lists that mix both. */
  media_type?: 'movie' | 'tv'
}
export interface Role extends Listed {
  character?: string
  vote_count?: number
}

const titlesOf = (id: number, name: string, key: string): CatalogView => {
  const url = address(`person/${id}/combined_credits`, key)
  return { title: name, url, page: (_, pages) => `${url}&page=${pages + 1}` }
}

const PAGE = 20
/** The best known first. TMDB gives them all at once, talk shows included: those where people play themselves are left out. */
export function knownFor(cast: Role[], page: number) {
  const played = cast.filter((c) => !/^(him|her)?self\b/i.test(c.character ?? ''))
  const best = (played.length ? played : cast).toSorted((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0))
  const once = [...new Map(best.map((c) => [`${c.media_type}${c.id}`, c])).values()] // two roles in the same title
  return once.slice((page - 1) * PAGE, page * PAGE)
}

const numbers = new Map<string, number>() // on TMDB, by media and IMDb id: those of the titles already seen in a row
const listed = once<Meta[]>() // the same titles come back from one catalog to the other
/** Titles of a catalog. TMDB lists them without the IMDb id the addons need: each one is asked for its own. */
export async function fetchTitles(url: string) {
  const { pathname, searchParams } = new URL(url)
  const media = /\/tv(\/|$)/.test(pathname) ? 'tv' : 'movie'
  const key = searchParams.get('api_key')!
  const answer = await getJson<{ results: Listed[] } | { cast: Role[] }>(url)
  const results = 'cast' in answer ? knownFor(answer.cast, Number(searchParams.get('page') ?? 1)) : answer.results
  const answers = await Promise.allSettled(
    results.map(({ id, media_type: own = media }) =>
      listed(`${own}/${id}`, async () => {
        const extra = own === 'tv' ? 'external_ids' : 'release_dates'
        const title = await getJson<Title>(address(`${own}/${id}`, key, `&append_to_response=${extra}`))
        const metas = titleMetas([title], own === 'tv' ? 'series' : 'movie')
        for (const meta of metas) numbers.set(`${own}/${meta.id}`, id)
        return metas
      }),
    ),
  )
  if (results.length && answers.every((a) => a.status === 'rejected')) throw new Error('TMDB does not answer')
  return answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : []))
}

const CINEMA = [2, 3] // limited, then everywhere; 1 is a premiere
const HOME = [4, 5, 6] // digital, disc, television
/** The first day in cinemas and the first at home, in any country. */
export function cinemaDates({ release_dates: dates }: Pick<Movie, 'release_dates'>): Meta['cinema'] {
  const all = dates?.results.flatMap((country) => country.release_dates) ?? []
  const first = (types: number[]) =>
    all
      .filter((x) => types.includes(x.type))
      .map((x) => x.release_date)
      .sort()[0]
  const from = first(CINEMA)
  return from ? { from, until: first(HOME) } : undefined
}

export const titleMetas = (titles: Title[], type: string): Meta[] =>
  titles.flatMap((title) => {
    const { overview, runtime, genres, poster_path: poster, backdrop_path: backdrop } = title
    const id = title.imdb_id || title.external_ids?.imdb_id
    const released = title.release_date ?? title.first_air_date
    if (!id) return []
    return {
      ...{ id, type, name: title.title ?? title.name ?? '', description: overview || undefined, genres: named(type, genres) },
      ...{ releaseInfo: released?.slice(0, 4), released, runtime: runtime ? `${runtime} min` : undefined },
      cinema: cinemaDates(title),
      poster: poster ? `https://image.tmdb.org/t/p/w342${poster}` : picture('poster/small', id),
      background: backdrop ? `https://image.tmdb.org/t/p/w1280${backdrop}` : picture('background/medium', id),
      logo: picture('logo/medium', id),
    }
  })

const CAST = 15
export function titleInfo(title: Title, key: string, type = 'movie'): TitleInfo {
  const { overview, tagline, runtime, origin_country: country, belongs_to_collection: collection } = title
  const name = title.title ?? title.name
  // Without a translation, TMDB gives the original title, maybe in another alphabet: the one of the addon is better.
  const foreign = name === (title.original_title ?? title.original_name) && title.original_language !== locale
  return {
    ...{ name: foreign ? undefined : name, genres: named(type, title.genres) },
    description: overview || undefined,
    ...{ tagline: tagline || undefined, runtime: runtime ? `${runtime} min` : undefined, country: countryName(country?.[0]) },
    sagas: collection ? [{ title: t('In the same series'), url: address(`collection/${collection.id}`, key) }] : [],
    cast: (title.credits ?? title.aggregate_credits)?.cast.slice(0, CAST).map(({ id, name, profile_path: photo, character, roles }) => ({
      ...{ name, role: character || roles?.[0]?.character || undefined },
      photo: photo ? `https://image.tmdb.org/t/p/w185${photo}` : undefined,
      titles: titlesOf(id, name, key),
    })),
  }
}

async function find(media: 'movie' | 'tv', imdb: string, key: string) {
  const number = numbers.get(`${media}/${imdb}`)
  if (number) return number
  type Found = Record<'movie_results' | 'tv_results', { id: number }[]>
  const found = await getJson<Found>(address(`find/${imdb}`, key, '&external_source=imdb_id'))
  return found[`${media}_results`][0]?.id
}

export interface Still {
  name?: string
  overview?: string
  air_date?: string | null
  still_path?: string | null
  /** In minutes. */
  runtime?: number | null
}
const UNNAMED = /^[eé]pisode \d+$/i // what TMDB answers when nobody translated the name
const SAME_DAY = 2 * 86_400_000 // ms: the date depends on the time zone
/** Pictures, lengths and texts by episode id. TMDB often cuts the seasons elsewhere: the episodes are matched by their place in the whole series, and only when the dates agree. */
export function matchStills(episodes: Episode[], stills: Still[]): Record<string, EpisodeInfo> {
  return Object.fromEntries(
    episodes.flatMap(({ id, released }, i) => {
      const { air_date: date, still_path: path, runtime, name = '', overview } = stills[i] ?? {}
      const near = Math.abs(Date.parse(date ?? '') - Date.parse(released ?? '')) <= SAME_DAY // false when one is unknown
      if (!near) return []
      const info: EpisodeInfo = {
        picture: path ? `https://image.tmdb.org/t/p/w500${path}` : undefined,
        runtime: runtime ? `${runtime} min` : undefined,
        name: UNNAMED.test(name) ? undefined : name || undefined,
        overview: overview || undefined,
      }
      return Object.values(info).some(Boolean) ? [[id, info]] : []
    }),
  )
}

interface Known {
  id: number
  info: TitleInfo
  seasons: { season_number: number; episode_count: number }[]
}
const known = once<Known | undefined>()
/** Its number on TMDB and its details. Nothing for a title TMDB does not know. */
const fetchKnown = (type: string, imdb: string, key: string) =>
  known(`${type}/${imdb}`, async () => {
    const [media, credits] = type === 'series' ? (['tv', 'aggregate_credits'] as const) : (['movie', 'credits'] as const)
    const id = await find(media, imdb, key)
    if (!id) return
    const title = await getJson<Title & Partial<Known>>(address(`${media}/${id}`, key, `&append_to_response=${credits}`))
    return { id, info: titleInfo(title, key, type), seasons: title.seasons ?? [] }
  })

const seasons = once<Still[]>()
/** Those of one season. `episodes`: of the whole series, in order. */
export async function fetchStills(imdb: string, episodes: Episode[], season: number, key: string): Promise<Record<string, EpisodeInfo>> {
  const series = await fetchKnown('series', imdb, key)
  if (!series) return {}
  const from = episodes.findIndex((v) => v.season === season)
  const to = episodes.findLastIndex((v) => v.season === season)
  const all: Still[] = []
  let start = 0
  await Promise.all(
    series.seasons
      .filter((s) => s.season_number > 0)
      .map(async ({ season_number: number, episode_count: count }) => {
        const first = start
        start += count
        if (first > to || start <= from) return
        const path = `tv/${series.id}/season/${number}`
        const found = await seasons(path, async () =>
          // Without their crew and guests, which are most of the answer.
          (await getJson<{ episodes: Still[] }>(address(path, key))).episodes.map(({ air_date, still_path, runtime, name, overview }) => ({
            air_date,
            still_path,
            runtime,
            name,
            overview,
          })),
        )
        found.slice(0, count).forEach((still, i) => (all[first + i] = still))
      }),
  )
  return matchStills(episodes.slice(from, to + 1), all.slice(from, to + 1))
}

/** Empty for a title TMDB does not know. */
export const fetchTitle = async (type: string, imdb: string, key: string): Promise<TitleInfo> =>
  (await fetchKnown(type, imdb, key))?.info ?? {}

/** A collection does not give the IMDb ids the addons need: each movie is asked for its own. */
export async function fetchCollection(url: string) {
  const key = new URL(url).searchParams.get('api_key')!
  const { parts } = await getJson<{ parts: Movie[] }>(url)
  return collectionMetas(
    await Promise.all(parts.map((m) => getJson<Movie>(address(`movie/${m.id}`, key, '&append_to_response=release_dates')))),
  )
}

/** In the order of release, those without a date last. */
export const collectionMetas = (movies: Movie[]): Meta[] =>
  titleMetas(
    movies.toSorted((a, b) => (a.release_date || '9999').localeCompare(b.release_date || '9999')),
    'movie',
  )
