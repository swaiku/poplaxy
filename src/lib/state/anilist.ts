// Catalogs, characters, seasons and watch order of anime, from AniList: free and without a key, 30 requests a minute.
// It has its own ids: ARM (arm.haglund.dev) gives those the addons know.
import { t } from '$lib/i18n'
import { dayFromNow } from '$lib/i18n/format'
import type { AnimeEntry, AnimeInfo, Catalog, Meta, Person, Stream } from '$lib/types'
import { getJson } from '$lib/utils/http'
import { isAnimeId, picture } from '$lib/utils/protocol'

export const ANILIST = 'https://graphql.anilist.co/'
const ARM = 'https://arm.haglund.dev/api/v2'

/** The same title elsewhere. Seasons often share an IMDb id. */
export interface Ids {
  anilist?: number | null
  imdb?: string | null
  kitsu?: number | null
  'thetvdb-season'?: number | null
  'themoviedb-season'?: number | null
}
const seasonOf = (ids?: Ids | null) => ids?.['thetvdb-season'] ?? ids?.['themoviedb-season'] ?? undefined

interface Relations {
  edges: { relationType: string; node: { id: number; type: string; format?: string | null; isAdult?: boolean; relations?: Relations } }[]
}
export interface Media {
  id: number
  type?: string
  format?: string | null
  isAdult?: boolean
  status?: string | null
  title: { english?: string | null; romaji?: string | null }
  startDate?: { year?: number | null; month?: number | null; day?: number | null }
  episodes?: number | null
  duration?: number | null
  description?: string | null
  bannerImage?: string | null
  coverImage?: { extraLarge?: string | null }
  genres?: string[]
  nextAiringEpisode?: { episode: number; airingAt: number } | null
  relations?: Relations
}
const FIELDS =
  'id type format isAdult status title{english romaji} startDate{year month day} episodes duration description bannerImage coverImage{extraLarge} genres nextAiringEpisode{episode airingAt}'

// "Hentai" is never asked for, and "Ecchi" is not offered.
const GENRES: Record<string, string> = {
  ...{ Action: t('Action'), Adventure: t('Adventure'), Comedy: t('Comedy'), Drama: t('Drama'), Fantasy: t('Fantasy') },
  ...{ Horror: t('Horror'), 'Mahou Shoujo': t('Magical girls'), Mecha: t('Mecha'), Music: t('Music'), Mystery: t('Mystery') },
  ...{ Psychological: t('Psychological'), Romance: t('Romance'), 'Sci-Fi': t('Science fiction'), 'Slice of Life': t('Slice of life') },
  ...{ Sports: t('Sports'), Supernatural: t('Supernatural'), Thriller: t('Thriller') },
}
export const animeGenres = Object.values(GENRES)
const named = (genres: string[] = []) => genres.flatMap((g) => GENRES[g] ?? [])

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL']

/** `genre`: '' for all of them, in the same orders; none for one AniList does not have. */
export function animeCatalogs(genre?: string, now = new Date()): Catalog[] {
  const make = (id: string, name: string, ranked: boolean, asked: Record<string, string>): Catalog => {
    const url = `${ANILIST}?${new URLSearchParams(asked)}`
    return {
      ...{ key: `anilist|anime|${id}`, title: `${name} · ${t('Anime')}`, addon: 'AniList', type: 'anime', searchable: true, ranked, url },
      page: (_, pages) => `${url}&page=${pages + 1}`,
    }
  }
  const slug = Object.keys(GENRES).find((g) => GENRES[g] === genre)
  if (genre && !slug) return []
  const among: Record<string, string> = slug ? { genre: slug } : {}
  const popular = make('popular', t('Popular'), true, { ...among, sort: 'POPULARITY_DESC' })
  const rated = make('rated', t('Top rated'), false, { ...among, sort: 'SCORE_DESC' })
  if (genre !== undefined) return [popular, rated, make('new', t('New'), false, { ...among, sort: 'START_DATE_DESC', out: '1' })]
  const season = SEASONS[Math.floor(now.getMonth() / 3)]
  return [
    make('trending', t('Trending'), true, { sort: 'TRENDING_DESC' }),
    make('season', t('This season'), true, { sort: 'POPULARITY_DESC', season, seasonYear: String(now.getFullYear()) }),
    popular,
    rated,
    make('movies', t('Movies'), false, { sort: 'POPULARITY_DESC', format: 'MOVIE' }),
  ]
}

export const animeSearch = (search: string) => `${ANILIST}?${new URLSearchParams({ search, sort: 'SEARCH_MATCH' })}`

async function ask<T>(query: string, variables: object): Promise<T> {
  return (await getJson<{ data: T }>(ANILIST, { query, variables })).data
}

/** In the order of the titles, null for those ARM does not know. */
const idsOf = async (media: { id: number }[]) =>
  media.length
    ? getJson<(Ids | null)[]>(
        `${ARM}/ids`,
        media.map(({ id }) => ({ anilist: id })),
      )
    : []

const year = (m: Media) => (m.startDate?.year ? `${m.startDate.year}` : undefined)
const nameOf = ({ title }: Media) => title.english || title.romaji || ''
const plainText = (html?: string | null) =>
  html
    ?.replace(/\(Source:[^)]*\)/i, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim() || undefined

/** `kitsu`: an addon knows the ids of Kitsu. The IMDb id comes first, every addon has it; a special has none of its own there. */
export function animeMeta(m: Media, ids: Ids | null | undefined, kitsu: boolean): Meta | undefined {
  const own = kitsu && ids?.kitsu ? `kitsu:${ids.kitsu}` : undefined
  const imdb = ids?.imdb ?? undefined
  const id = m.format !== 'MOVIE' && seasonOf(ids) === 0 ? (own ?? imdb) : (imdb ?? own)
  if (!id) return
  const { year: y, month = 1, day = 1 } = m.startDate ?? {}
  return {
    ...{ id, imdb_id: imdb, type: m.format === 'MOVIE' ? 'movie' : 'series', name: nameOf(m), genres: named(m.genres) },
    ...{ description: plainText(m.description), releaseInfo: year(m), runtime: m.duration ? `${m.duration} min` : undefined },
    released: y ? new Date(Date.UTC(y, (month ?? 1) - 1, day ?? 1)).toISOString() : undefined,
    poster: m.coverImage?.extraLarge ?? undefined,
    background: id === imdb ? picture('background/medium', id) : (m.bannerImage ?? undefined),
    logo: id === imdb ? picture('logo/medium', id) : undefined,
  }
}

const LIST = `query($page:Int,$sort:[MediaSort],$season:MediaSeason,$seasonYear:Int,$genre:String,$format:MediaFormat,$search:String,$status_in:[MediaStatus],$popularity_greater:Int){
  Page(page:$page,perPage:30){media(type:ANIME,isAdult:false,format_not:MUSIC,sort:$sort,season:$season,seasonYear:$seasonYear,genre:$genre,format:$format,search:$search,status_in:$status_in,popularity_greater:$popularity_greater){${FIELDS}}}}`
const STAFF = `query($id:Int,$page:Int){Staff(id:$id){characterMedia(page:$page,perPage:30,sort:[POPULARITY_DESC]){nodes{${FIELDS}}}}}`
const SEEN = 2000 // people who listed a title, for the new ones: below, hardly any addon has it

/** Titles of a catalog of `animeCatalogs`, of a search, or those a voice was heard in. */
export async function fetchAnimeList(url: string, kitsu: boolean): Promise<Meta[]> {
  const { page = 1, staff, out, seasonYear, ...asked } = Object.fromEntries(new URL(url).searchParams)
  const media = staff
    ? (await ask<{ Staff: { characterMedia: { nodes: Media[] } } }>(STAFF, { id: Number(staff), page: Number(page) })).Staff.characterMedia
        .nodes
    : (
        await ask<{ Page: { media: Media[] } }>(LIST, {
          ...asked,
          page: Number(page),
          seasonYear: seasonYear ? Number(seasonYear) : undefined,
          ...(out ? { status_in: ['RELEASING', 'FINISHED'], popularity_greater: SEEN } : {}),
        })
      ).Page.media
  const shown = media.filter((m) => !m.isAdult && m.type !== 'MANGA')
  const ids = await idsOf(shown)
  const metas = shown.flatMap((m, i) => animeMeta(m, ids[i], kitsu) ?? [])
  return [...new Map(metas.toReversed().map((m) => [m.id, m])).values()].toReversed() // two seasons with the same id: the first one listed
}

const FORMATS: Record<string, string> = { MOVIE: t('Movie'), SPECIAL: t('Special'), OVA: 'OVA', ONA: 'ONA', TV_SHORT: t('Short episodes') }

/** "Finished", "Ongoing · episode 9 tomorrow"… `series`: every season counts, otherwise only the first of the list. */
export function animeState(media: Media[], series: boolean, now = Date.now()) {
  const list = series ? media : media.slice(0, 1)
  const airing = list.find((m) => m.status === 'RELEASING')
  if (airing) {
    const next = airing.nextAiringEpisode
    if (!next) return t('Ongoing')
    return t('Ongoing · episode {episode} {when}', { episode: next.episode, when: dayFromNow(next.airingAt * 1000, now) })
  }
  if (list.some((m) => m.status === 'HIATUS')) return t('On hiatus')
  const coming = list.find((m) => m.status === 'NOT_YET_RELEASED')
  if (coming) return list.length > 1 ? t('More is coming') : t('Coming soon')
  if (list.length === 1 && list[0].status === 'CANCELLED') return t('Cancelled')
  return list.length ? t('Finished') : undefined
}

// What belongs to the same story. A spin-off or an adaptation is another one, a shared character even more so.
const STORY = ['PREQUEL', 'SEQUEL', 'PARENT', 'SIDE_STORY', 'SUMMARY']
const ROUNDS = 3
const MOST = 50 // titles in a page of AniList
const MEDIA = `query($ids:[Int]){Page(perPage:${MOST}){media(id_in:$ids,type:ANIME,isAdult:false,format_not:MUSIC){${FIELDS} relations{edges{relationType(version:2) node{id type format isAdult relations{edges{relationType(version:2) node{id type format isAdult}}}}}}}}}`

/** The titles of the same story around one, as far as its relations were asked for. */
export const related = ({ relations }: Pick<Media, 'relations'>): number[] =>
  (relations?.edges ?? [])
    .filter(({ relationType, node }) => node.type === 'ANIME' && STORY.includes(relationType) && !node.isAdult && node.format !== 'MUSIC')
    .flatMap(({ node }) => [node.id, ...related(node)])

/** Relations are asked for two at a time: AniList counts the requests, not what is nested in them. Those of the last ones are asked for in turn. */
async function story(from: number[]) {
  const asked = new Set<number>()
  const found: Media[] = []
  let ids = from
  for (let round = 0; round < ROUNDS && ids.length; round++) {
    ids.forEach((id) => asked.add(id))
    const { media } = (await ask<{ Page: { media: Media[] } }>(MEDIA, { ids })).Page
    found.push(...media)
    ids = [...new Set(media.flatMap(related))].filter((id) => !asked.has(id)).slice(0, MOST - asked.size)
  }
  return found
}

/** As it came out, what has no date yet last. */
export const inReleaseOrder = (media: Media[]) => {
  const date = ({ startDate: d }: Media) => (d?.year ?? 9999) * 10000 + (d?.month ?? 12) * 100 + (d?.day ?? 31)
  return media.toSorted((a, b) => date(a) - date(b))
}

/** Titles without an id an addon knows are left out: they could not be opened. */
export const watchOrder = (media: Media[], ids: (Ids | null)[], kitsu: boolean, page: string, main: number): AnimeEntry[] =>
  media.flatMap((m, i) => {
    const season = seasonOf(ids[i])
    // On the page of the whole series, its seasons are already there.
    const here = m.format !== 'MOVIE' && ids[i]?.imdb === page && season ? season : undefined
    // From one page of Kitsu to another; from one of IMDb, only for what it has no page of its own for.
    const split = kitsu && ids[i]?.kitsu && (isAnimeId(page) || ids[i]?.imdb === page)
    const own = split ? { ...ids[i], imdb: undefined } : ids[i]
    const meta = animeMeta(m, here ? ids[i] : own, kitsu)
    if (!meta || (meta.id === page && !here && m.id !== main)) return []
    const format = FORMATS[m.format ?? ''] ?? (season ? t('Season {season}', { season }) : t('TV series'))
    const line = [format, year(m), (m.episodes ?? 0) > 1 && t('{count} ep.', { count: m.episodes! })].filter(Boolean).join(' · ')
    return { id: m.id, meta, season: here, line }
  })

interface Role {
  node: { name: { full: string }; image?: { large?: string | null } }
  voiceActors?: { id: number; name: { full: string } }[]
}
const CHARACTERS =
  'query($id:Int){Media(id:$id){characters(sort:[ROLE,RELEVANCE],perPage:20){edges{node{name{full} image{large}} voiceActors(language:JAPANESE){id name{full}}}}}}'
export const charactersOf = (roles: Role[]): Person[] =>
  roles.flatMap(({ node, voiceActors: [voice] = [] }) =>
    voice
      ? {
          ...{ name: node.name.full, role: voice.name.full, photo: node.image?.large ?? undefined },
          titles: {
            title: voice.name.full,
            url: `${ANILIST}?staff=${voice.id}`,
            page: (_: number, pages: number) => `${ANILIST}?staff=${voice.id}&page=${pages + 1}`,
          },
        }
      : [],
  )

const casts = new Map<number, Promise<Person[]>>()
/** Of one season: they change from one to the next. */
export function fetchCharacters(id: number) {
  let request = casts.get(id)
  if (!request) {
    request = ask<{ Media: { characters: { edges: Role[] } } }>(CHARACTERS, { id }).then((r) => charactersOf(r.Media.characters.edges))
    request.catch(() => casts.delete(id))
    casts.set(id, request)
  }
  return request.catch(() => [])
}

const SOURCES: Record<string, string> = { kitsu: 'kitsu', mal: 'myanimelist', anilist: 'anilist', anidb: 'anidb' }

// By POST: with GET, ARM gives the same wrong title for every id (seen in December 2026).
const idsFrom = (id: string) => {
  const [base, number] = id.split(':')
  return getJson<Ids | null>(`${ARM}/ids`, { [SOURCES[base]]: Number(number) })
}

const NAMED = 'query($search:String){Page(perPage:25){media(search:$search,type:ANIME,isAdult:false,format_not:MUSIC){id}}}'
/** The seasons of a title of IMDb. ARM may know none of them by that id (seen in December 2026): they are then looked for by name, and only those it says are the same title are kept. */
async function seasonsOf(imdb: string, name: string) {
  const known = await getJson<Ids[]>(`${ARM}/imdb?id=${imdb}`).catch(() => [])
  if (known.length) return known
  const { media } = (await ask<{ Page: { media: { id: number }[] } }>(NAMED, { search: name })).Page
  return (await idsOf(media)).filter((x) => x?.imdb === imdb)
}

interface Link {
  site: string
  url: string | null
  type: string
  isDisabled: boolean | null
}
const LINKS = 'query($id:Int){Media(id:$id){externalLinks{site url type isDisabled}}}'
/** One page per platform, not always open in every country: AniList does not tell. */
export const platformsOf = (links: Link[]): Stream[] => {
  const open = links.filter((l) => l.type === 'STREAMING' && !l.isDisabled && l.url)
  const first = open.filter((l, i) => open.findIndex((x) => x.site === l.site) === i)
  return first.map((l) => ({ name: l.site, externalUrl: l.url!.replace(/^http:/, 'https:'), addon: 'AniList' }))
}

const platforms = new Map<number, Promise<Stream[]>>()
/** Where to watch an anime known by an anime database only. */
export async function fetchPlatforms(id: string) {
  const anilist = (await idsFrom(id))?.anilist
  if (!anilist) return []
  let request = platforms.get(anilist)
  if (!request) {
    request = ask<{ Media: { externalLinks: Link[] } }>(LINKS, { id: anilist }).then((r) => platformsOf(r.Media.externalLinks))
    request.catch(() => platforms.delete(anilist))
    platforms.set(anilist, request)
  }
  return request
}

/** Undefined for a title that is not an anime. */
export async function fetchAnimeInfo(id: string, imdb: string | undefined, name: string, kitsu: boolean): Promise<AnimeInfo | undefined> {
  const own = isAnimeId(id)
  const known = own ? [await idsFrom(id)] : imdb ? await seasonsOf(imdb, name) : []
  const found = await story(known.flatMap((x) => x?.anilist ?? []).slice(0, MOST))
  const media = inReleaseOrder(found)
  const ids = await idsOf(media).catch(() => [])
  // The first season may only come with the relations.
  const same = own ? known : [...known, ...ids.filter((x) => x?.imdb === imdb)]
  const main = (same.find((x) => x?.anilist && seasonOf(x) === 1) ?? known.find((x) => x?.anilist))?.anilist
  const first = media.find((m) => m.id === main)
  if (!main || !first) return
  return {
    genres: named(first.genres),
    state: animeState([first, ...media.filter((m) => m !== first)], !own && first.format !== 'MOVIE'),
    order: watchOrder(media, ids, kitsu, id, main),
    current: main,
  }
}
