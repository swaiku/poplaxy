// Stremio addon protocol: https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md
import type { Manifest, ManifestCatalog, Meta, Ratings } from '$lib/types'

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

export const extraNames = (c: ManifestCatalog) => c.extra?.map((e) => e.name) ?? c.extraSupported ?? []
export const requiredExtras = (c: ManifestCatalog) => c.extra?.filter((e) => e.isRequired).map((e) => e.name) ?? c.extraRequired ?? []

export const trailerLinks = (meta?: Pick<Meta, 'links'> | null) =>
  (meta?.links ?? []).map((l) => l.trailers).filter((url): url is string => /^https?:\/\//i.test(url ?? ''))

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

// Ongoing series: Cinemeta gives "2025–", without an end year.
export const years = (meta: Pick<Meta, 'releaseInfo'>) => String(meta.releaseInfo ?? '').replace(/\s*[-–—]\s*$/, '')
