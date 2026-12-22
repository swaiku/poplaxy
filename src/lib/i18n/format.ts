import type { Video } from '$lib/types'
import { t } from '.'

/** "S1 E2" */
export const episodeTag = (video: Video) => t('S{season} E{episode}', { season: video.season ?? '', episode: video.episode ?? '' })
