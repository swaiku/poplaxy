// Stremio addon protocol: https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md
import { t } from '$lib/i18n'
import type { Manifest, ManifestCatalog, Meta, Person, Ratings } from '$lib/types'
import { isHttp } from './http'

export function addonBase(input: string) {
  const url = input.trim().replace(/^stremio:\/\//i, 'https://')
  // shortcut: https only (the browser blocks mixed content), use a native fetch for an addon on the local network
  if (!/^https:\/\/.+\/manifest\.json$/i.test(url)) throw new Error('The address must start with https:// and end with /manifest.json')
  return url.slice(0, -'/manifest.json'.length)
}

export function resourceUrl(base: string, resource: string, type: string, id: string, extra?: Record<string, string>) {
  const args = extra
    ? '/' +
      Object.entries(extra)
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('&')
    : ''
  return `${base}/${resource}/${encodeURIComponent(type)}/${encodeURIComponent(id)}${args}.json`
}

export function supports(manifest: Pick<Manifest, 'types' | 'idPrefixes' | 'resources'>, resource: string, type: string, id: string) {
  const found = manifest.resources?.find((x) => (typeof x === 'string' ? x : x.name) === resource)
  if (!found) return false
  const own = typeof found === 'string' ? undefined : found
  const types = own?.types ?? manifest.types ?? []
  const prefixes = own?.idPrefixes ?? manifest.idPrefixes
  return types.includes(type) && (!prefixes?.length || prefixes.some((p) => id.startsWith(p)))
}

/** What the app shows. The titles of an anime catalog are themselves movies or series. */
export const CATALOG_TYPES = ['movie', 'series', 'anime']

/** Ids of the anime databases, where each season is a title of its own: what IMDb or TMDB say is about the whole series. */
export const isAnimeId = (id: string) => /^(kitsu|mal|anilist|anidb):/.test(id)

/** A season of an anime becomes its whole series, known by IMDb: the seasons then share an id, and count as one title. A special keeps its own page. */
export const wholeSeries = (meta: Meta): Meta =>
  isAnimeId(meta.id) && meta.type === 'series' && meta.animeType === 'TV' && /^tt\d+$/.test(meta.imdb_id ?? '')
    ? { ...meta, id: meta.imdb_id! }
    : meta

export const extraNames = (c: ManifestCatalog) => c.extra?.map((e) => e.name) ?? c.extraSupported ?? []
export const requiredExtras = (c: ManifestCatalog) => c.extra?.filter((e) => e.isRequired).map((e) => e.name) ?? c.extraRequired ?? []

/** What an addon brings to the app, in words. */
export function brings({ resources, catalogs = [] }: Pick<Manifest, 'resources' | 'catalogs'>) {
  const has = (name: string) => resources.some((x) => (typeof x === 'string' ? x : x.name) === name)
  const used = catalogs.filter((c) => CATALOG_TYPES.includes(c.type))
  return [
    used.some((c) => !requiredExtras(c).length) && t('Catalogs'),
    used.some((c) => extraNames(c).includes('search')) && t('Search'),
    has('stream') && t('Sources'),
    has('meta') && t('Title details'),
    has('subtitles') && t('Subtitles'),
  ].filter((x) => x !== false)
}

export const trailerLinks = (meta?: Pick<Meta, 'links'> | null) => (meta?.links ?? []).map((l) => l.trailers).filter(isHttp)

/** The actors with their photo, from the addons that give them. */
export const faces = (meta: Pick<Meta, 'app_extras'>): Person[] =>
  (meta.app_extras?.cast ?? []).map(({ name, character, photo }) => ({ name, role: character || undefined, photo: photo || undefined }))

/** YouTube id of the trailer, if there is one. */
export const trailer = (meta: Pick<Meta, 'trailers' | 'trailerStreams'>) =>
  [...(meta.trailers ?? []).map((x) => x.source), ...(meta.trailerStreams ?? []).map((x) => x.ytId)].find((id) => /^[\w-]{11}$/.test(id))

interface SparqlResult {
  results?: { bindings?: { by?: { value: string }; score?: { value: string } }[] }
}

// Review scores from Wikidata: "87%" for Rotten Tomatoes (which also has an "8.1/10" average), "74/100" for Metacritic.
export function pressRatings(result: SparqlResult | null): Ratings {
  const find = (critic: string, re: RegExp) =>
    result?.results?.bindings
      ?.filter((b) => b.by?.value.endsWith(`/${critic}`))
      .map((b) => b.score?.value.match(re)?.[1])
      .find(Boolean)
  return { tomatoes: find('Q105584', /^(\d{1,3})\s?%$/), metacritic: find('Q150248', /^(\d{1,3})\/100$/) }
}

export const imdbId = (meta: Pick<Meta, 'id' | 'imdb_id'>) => (meta.imdb_id ?? meta.id).match(/^tt\d+/)?.[0]

/** The pictures are those of Cinemeta. */
export const picture = (kind: string, id: string) => `https://images.metahub.space/${kind}/${id}/img`

/** Pictures of a title that may have come with its poster only, like those of Simkl. */
export const wideOf = ({ id, background }: Pick<Meta, 'id' | 'background'>) =>
  background ?? (/^tt\d+$/.test(id) ? picture('background/medium', id) : undefined)
export const logoOf = ({ id, logo }: Pick<Meta, 'id' | 'logo'>) => logo ?? (/^tt\d+$/.test(id) ? picture('logo/medium', id) : undefined)

// Ongoing series: Cinemeta gives "2025–", without an end year.
export const years = (meta: Pick<Meta, 'releaseInfo'>) => String(meta.releaseInfo ?? '').replace(/\s*[-–—]\s*$/, '')
