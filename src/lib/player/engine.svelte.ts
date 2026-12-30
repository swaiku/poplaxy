import { sendNative } from '$lib/platform'
import { locale, t } from '$lib/i18n'
import type { Commands, PlayerState } from '$lib/types'
import { handle } from './web'

// The same contract for the three engines: mpv (linux/src), Media3 (NativePlayer.kt) and the browser (web.ts).
// The interface sends commands, the engine sends back pieces of state.
const EMPTY: PlayerState = {
  pos: 0,
  dur: 0,
  loaded: 0,
  seekable: true,
  paused: false,
  buffering: true,
  tracks: [],
  chapters: [],
  song: '',
  level: undefined,
  ended: false,
  error: '',
}

export const player: PlayerState = $state({ ...EMPTY })

type Send = <C extends keyof Commands>(command: C, value: Commands[C]) => unknown
let elsewhere: Send | undefined
/** Sends the commands to the player of another device, or back to the one of this device. */
export const sendTo = (other?: Send) => void (elsewhere = other)

window.__player = (patch) => Object.assign(player, patch)

export function send<C extends keyof Commands>(command: C, value: Commands[C]) {
  // On stop too: an error left here would close the next video before it loads.
  if (command === 'load' || command === 'stop') Object.assign(player, EMPTY)
  if (elsewhere) return void elsewhere(command, value)
  if (!sendNative(command, value)) handle(command, value)
}

const names = new Intl.DisplayNames(locale, { type: 'language', fallback: 'none' })

// "fre", "fra", "fr-FR" → "fr"
export function langCode(lang: string) {
  try {
    return new Intl.Locale(lang === 'pob' ? 'pt-BR' : lang).language
  } catch {
    return ''
  }
}

export function langName(lang: string) {
  const code = langCode(lang)
  return (code && code !== 'und' && names.of(code)) || lang || t('Unknown language')
}
