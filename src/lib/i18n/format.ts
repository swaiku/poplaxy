import type { Video } from '$lib/types'
import { locale, t } from '.'

/** "S1 E2" */
export const episodeTag = (video: Video) => t('S{season} E{episode}', { season: video.season ?? '', episode: video.episode ?? '' })

const DAY = 86_400_000 // ms
/** "tomorrow", "in 3 days": by the calendar, not by the hour. */
export function dayFromNow(time: number, now = Date.now()) {
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0)
  const days = Math.max(0, Math.round((midnight(time) - midnight(now)) / DAY))
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day')
}

const regions = new Intl.DisplayNames(locale, { type: 'region' })
/** "FR" */
export const countryName = (code?: string | null) => (/^[a-z]{2}$/i.test(code ?? '') ? regions.of(code!.toUpperCase()) : undefined)
