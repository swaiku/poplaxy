// The addons a new installation starts with.
import type { Addon } from '$lib/types'

export const CINEMETA = 'https://v3-cinemeta.strem.io'
const SUBTITLES = 'https://opensubtitles-v3.strem.io'
const TRAILERS = 'https://trailers.example' // trailers as direct links; without it, they open on YouTube
/** Pages of the titles on Netflix, Prime Video…, in the country of the user. */
export const WATCHHUB = 'https://watchhub.strem.io'
/** Gives the anime their own pages. Follows the Anime tab (addons.svelte.ts). */
export const KITSU = 'https://anime-kitsu.strem.fun'
const LIBRE = './libre'
/** Catalog of the free movies: hidden and last until the user decides otherwise. */
export const LIBRE_KEY = `${LIBRE}|movie|libre`

const on = (base: string): Addon => ({ base, manifest: null, off: false })
/** Listed in the settings, but not used until someone turns them on: Poplaxy does not choose third-party links for its users. */
const off = (base: string): Addon => ({ base, manifest: null, off: true })

export const DEFAULT_ADDONS = [on(CINEMETA), on(KITSU), on(WATCHHUB), off(SUBTITLES), off(TRAILERS), off(LIBRE)]
/** The rows do not depend on these: the first start does not wait for them. */
export const EXTRAS = [WATCHHUB, SUBTITLES, TRAILERS]
