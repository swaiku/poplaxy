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

/** "March 26", with the year when it is not this one. */
export function shortDate(date = '', now = Date.now()) {
  const day = new Date(date)
  if (Number.isNaN(day.getTime())) return ''
  const year = day.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric'
  return day.toLocaleDateString(locale, { day: 'numeric', month: 'long', year })
}

/** "43 min left" */
export const timeLeft = ({ pos, dur }: { pos: number; dur: number }) => t('{time} left', { time: `${Math.ceil((dur - pos) / 60)} min` })

const regions = new Intl.DisplayNames(locale, { type: 'region' })
/** "FR" */
export const countryName = (code?: string | null) => (/^[a-z]{2}$/i.test(code ?? '') ? regions.of(code!.toUpperCase()) : undefined)
