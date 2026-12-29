// Lists and ratings of MDBList, with the key the user gives in the settings.
import { locale, t } from '$lib/i18n'
import type { Catalog, Meta, Prefs, Ratings, TitleInfo } from '$lib/types'
import { countryName } from '$lib/i18n/format'
import { getJson } from '$lib/utils/http'
import { once } from '$lib/utils/once'
import { picture } from '$lib/utils/protocol'

export const MDBLIST = 'https://api.mdblist.com/'

type Media = 'movie' | 'show'
interface Rating {
  source: string
  value: number | null
}
export interface Item {
  imdb_id?: string | null
  mediatype: Media
  title: string
  release_date?: string | null
  runtime?: number | null
  description?: string | null
  poster?: string | null
  genre?: string[]
  ratings?: Rating[]
}
type OwnList = NonNullable<Prefs['mdblistOwn']>[number]

// In the address: their server refuses the header an OAuth token needs from a web page.
const address = (path: string, key: string, args = '') => `${MDBLIST}${path}?apikey=${encodeURIComponent(key)}${args}`

/** Fails when MDBList refuses the key. */
export const checkKey = (key: string) => getJson(address('user', key))

const OFFICIAL = [
  { slug: 'trending', name: t('Trending'), ranked: true },
  { slug: 'popular', name: t('Popular on MDBList'), ranked: true },
  { slug: 'moviemeter', name: 'IMDb MovieMeter', ranked: true },
  { slug: 'justwatch-streaming-charts', name: t('Top streaming (JustWatch)'), ranked: true },
  { slug: 'most-watched-week', name: t('Most watched this week'), ranked: true },
  { slug: 'most-watched', name: t('Most watched this year'), ranked: true },
  { slug: 'anticipated', name: t('Most anticipated'), ranked: false },
]
const MEDIA = [
  { media: 'movie', type: 'movie', label: t('Movies') },
  { media: 'show', type: 'series', label: t('Series') },
]
const PAGE = '&unified=true&limit=100&append_to_response=ratings,poster,description,genre'

/** The official lists, then those of the account. */
export function mdblists(key: string, own: OwnList[] = []): Catalog[] {
  const make = (id: string, path: string, args = '') => ({
    ...{ key: `list|${id}`, list: id, addon: 'MDBList', searchable: false },
    url: address(`lists/${path}/items`, key, `${PAGE}&lang=${locale}${args}`),
  })
  const official = OFFICIAL.flatMap(({ slug, name, ranked }) =>
    MEDIA.map(({ media, type, label }) => ({
      ...make(`mdblist-${slug}-${type}`, `official/${slug}`, `&mediatype=${media}`),
      ...{ title: `${name} · ${label}`, type, ranked },
    })),
  )
  const mine = own.map(({ id, name, media }) => {
    const list = make(`mdblist-${id}`, `${id}`)
    const type = MEDIA.find((m) => m.media === media)?.type
    return { ...list, title: name, type, page: (skip: number) => `${list.url}&offset=${skip}` }
  })
  return [...official, ...mine]
}

/** The lists the account made or liked. */
// shortcut: 100 liked lists at most and no list imported from another site, add /external/lists/user when someone asks
export async function fetchOwn(key: string): Promise<OwnList[]> {
  type Found = { id: number; name: string; mediatype?: string | null }
  const [made, { lists: liked }] = await Promise.all([
    getJson<Found[]>(address('lists/user', key, '&unified=true')),
    getJson<{ lists: Found[] }>(address('lists/liked', key)),
  ])
  return [...new Map([...made, ...liked].map(({ id, name, mediatype }) => [id, { id, name, media: mediatype ?? undefined }])).values()]
}

const valueOf = (ratings: Rating[] | undefined, source: string) => ratings?.find((r) => r.source === source)?.value || undefined

// "science-fiction" is "Sci-Fi" for Cinemeta.
const genreName = (slug: string) =>
  slug === 'science-fiction' ? 'Sci-Fi' : slug.replace(/(^|-)(\w)/g, (_, dash, c) => (dash && ' ') + c.toUpperCase())

// For a series, it is the length of all the episodes together.
const minutes = (media: string, runtime?: number | null) => (media === 'movie' && runtime ? `${runtime} min` : undefined)

/** The addons need the IMDb id: titles without one are left out. */
export const itemMetas = (items: Item[]): Meta[] =>
  items.flatMap(({ imdb_id: id, mediatype, title, release_date: date, runtime, description, poster, genre, ratings }) =>
    id
      ? {
          ...{ id, type: mediatype === 'show' ? 'series' : 'movie', name: title, description: description ?? undefined },
          ...{ released: date ?? undefined, releaseInfo: date?.slice(0, 4), runtime: minutes(mediatype, runtime) },
          ...{ genres: genre?.map(genreName), imdbRating: valueOf(ratings, 'imdb')?.toFixed(1) },
          poster: poster?.replace('/w200/', '/w342/') ?? picture('poster/small', id),
          ...{ background: picture('background/medium', id), logo: picture('logo/medium', id) },
        }
      : [],
  )

export const titleRatings = (ratings?: Rating[]): Ratings => ({
  tomatoes: valueOf(ratings, 'tomatoes')?.toString(),
  audience: valueOf(ratings, 'popcorn')?.toString(),
  metacritic: valueOf(ratings, 'metacritic')?.toString(),
  letterboxd: valueOf(ratings, 'letterboxd')?.toFixed(1),
  trakt: valueOf(ratings, 'trakt')?.toString(),
  tmdb: valueOf(ratings, 'tmdb')?.toString(),
  rogerebert: valueOf(ratings, 'rogerebert')?.toString(),
  mdblist: true,
})

export interface Title {
  type: Media
  score?: number | null
  description?: string | null
  /** Only there when the description is translated. */
  description_en?: string
  runtime?: number | null
  country?: string | null
  awards?: string | null
  age_rating?: number | null
  ratings?: Rating[]
  franchises?: { kind: 'collection' | 'universe'; list_id: number; name: string }[]
  recommendations?: Item[]
}

export function titleInfo(title: Title, key: string): TitleInfo {
  const { type, score, description, description_en: translated, runtime, country, awards, age_rating: age, ratings } = title
  const saga = title.franchises?.find((f) => f.kind === 'collection')
  const universe = title.franchises?.find((f) => f.kind === 'universe')
  const view = (list: number, name: string) => ({ title: name, url: address(`lists/${list}/items`, key, `${PAGE}&lang=${locale}`) })
  return {
    description: (locale === 'en' || translated) && description ? description : undefined,
    ...{ runtime: minutes(type, runtime), country: countryName(country), awards: awards ?? undefined, age: age || undefined },
    ratings: { ...titleRatings(ratings), score: score ? `${score}` : undefined },
    sagas: [...(saga ? [view(saga.list_id, t('In the same series'))] : []), ...(universe ? [view(universe.list_id, universe.name)] : [])],
    recommended: itemMetas(title.recommendations ?? []),
  }
}

const titles = once<TitleInfo>() // a free account has 1000 requests a day
export function fetchTitle(type: string, imdb: string, key: string) {
  const path = `imdb/${type === 'series' ? 'show' : 'movie'}/${imdb}`
  return titles(path, async () =>
    titleInfo(await getJson<Title>(address(path, key, `&lang=${locale}&append_to_response=franchises,recommendations`)), key),
  )
}
