// Le même contrat pour les deux moteurs natifs : mpv (linux/src) et Media3 (Player.kt).
// L'interface envoie des commandes, le moteur renvoie des morceaux d'état.
const EMPTY = { pos: 0, dur: 0, paused: false, buffering: true, tracks: [], chapters: [], ended: false, error: '' }

export const player = $state({ ...EMPTY })

window.__player = (patch) => Object.assign(player, patch)

export function send(command, value = null) {
  if (command === 'load') Object.assign(player, EMPTY)
  if (window.linux) window.linux.player(command, value)
  else if (window.android) window.android.player(command, JSON.stringify(value))
  else player.error = "le lecteur n'existe que dans l'app Linux ou Android TV"
}

const names = new Intl.DisplayNames('fr', { type: 'language', fallback: 'none' })

// « fre », « fra », « fr-FR » → « fr »
export function langCode(lang) {
  try {
    return new Intl.Locale(lang === 'pob' ? 'pt-BR' : lang).language
  } catch {
    return ''
  }
}
export const langName = (lang) => (langCode(lang) && langCode(lang) !== 'und' && names.of(langCode(lang))) || lang || 'Langue inconnue'
