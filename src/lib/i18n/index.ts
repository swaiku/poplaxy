import { fr } from './fr'

// Chosen in the settings (Prefs.lang), otherwise the language of the system. Read here because the state itself needs the texts.
function chosen(): unknown {
  try {
    return JSON.parse(localStorage.getItem('prefs')!).lang
  } catch {
    return undefined
  }
}
const french = String(chosen() ?? globalThis.navigator?.language).startsWith('fr')

export const locale = french ? 'fr' : 'en'

/** Text of the interface in the chosen language. The English text is the key, `{name}` is replaced by its value. */
export const t = (text: string, values: Record<string, string | number> = {}) =>
  ((french && fr[text]) || text).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''))
