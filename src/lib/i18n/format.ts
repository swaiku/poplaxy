import type { Video } from '$lib/types'
import { locale, t } from '.'

/** "S1 E2" */
export const episodeTag = (video: Video) => t('S{season} E{episode}', { season: video.season ?? '', episode: video.episode ?? '' })

const regions = new Intl.DisplayNames(locale, { type: 'region' })
/** "FR" */
export const countryName = (code?: string | null) => (/^[a-z]{2}$/i.test(code ?? '') ? regions.of(code!.toUpperCase()) : undefined)
