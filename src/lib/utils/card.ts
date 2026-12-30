// What is written on a poster, as chosen in the settings.
import { t } from '$lib/i18n'
import type { CardInfo, Meta } from '$lib/types'
import { isUpcoming } from './progress'
import { years } from './protocol'

const DAY = 24 * 3600 * 1000 // ms
const NEW = 45 * DAY // after the release
const LONGEST_RUN = 120 * DAY // in cinemas, when nobody knows the date at home

const RANKED = 10
export const rankAt = (i: number, ranked?: boolean) => (ranked && i < RANKED ? i + 1 : undefined)

/** Only in cinemas for now: there is nothing to watch at home yet. */
function inCinemas({ cinema }: Meta, now: number) {
  const from = Date.parse(cinema?.from ?? '')
  return now >= from && now < (Date.parse(cinema?.until ?? '') || from + LONGEST_RUN)
}

/** `rank`: place in a popularity list. */
export function cardInfo(meta: Meta, wanted: CardInfo[], rank?: number, now = Date.now()) {
  const has = (info: CardInfo) => wanted.includes(info)
  const age = now - Date.parse(meta.released ?? '') // NaN when unknown: neither soon nor new
  const release = inCinemas(meta, now) ? 'cinema' : age < 0 ? 'soon' : age < NEW ? 'new' : undefined
  const seasons = new Set(meta.videos?.filter((v) => v.season > 0 && !isUpcoming(v, now)).map((v) => v.season)).size
  const genre = (meta.genres ?? meta.genre)?.[0]
  return {
    rank: has('rank') ? rank : undefined,
    release: has('release') ? release : undefined,
    rating: has('rating') ? meta.imdbRating : undefined,
    title: has('title') ? meta.name : undefined,
    line: [
      has('kind') && (meta.type === 'series' ? t('TV series') : t('Movie')),
      has('genre') && genre && t(genre),
      has('year') && years(meta),
      has('seasons') && seasons > 0 && (seasons > 1 ? t('{count} seasons', { count: seasons }) : t('1 season')),
      has('runtime') && meta.runtime,
    ].filter((x): x is string => !!x),
  }
}
