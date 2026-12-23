// What is written on a poster, as chosen in the settings.
import type { CardInfo, Meta } from '$lib/types'
import { years } from './protocol'

const NEW = 45 * 24 * 3600 * 1000 // ms after the release

const RANKED = 10
export const rankAt = (i: number, ranked?: boolean) => (ranked && i < RANKED ? i + 1 : undefined)

/** `rank`: place in a popularity list. */
export function cardInfo(meta: Meta, wanted: CardInfo[], rank?: number, now = Date.now()) {
  const has = (info: CardInfo) => wanted.includes(info)
  const age = now - Date.parse(meta.released ?? '') // NaN when unknown: neither soon nor new
  const release = age < 0 ? 'soon' : age < NEW ? 'new' : undefined
  return {
    rank: has('rank') ? rank : undefined,
    release: has('release') ? release : undefined,
    rating: has('rating') ? meta.imdbRating : undefined,
    line: [has('genre') && (meta.genres ?? meta.genre)?.[0], has('year') && years(meta), has('runtime') && meta.runtime].filter(
      (x): x is string => !!x,
    ),
  }
}
