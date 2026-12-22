import { langName } from '$lib/player/engine.svelte'

/** Languages offered in the settings. */
export const LANGUAGES = ['fr', 'en', 'es', 'de', 'it', 'pt', 'nl', 'pl', 'ru', 'uk', 'tr', 'ar', 'hi', 'ja', 'ko', 'zh']

export const capitalized = (language: string) => langName(language).replace(/^./, (c) => c.toUpperCase())
