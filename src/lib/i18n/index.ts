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

const plural = new Intl.PluralRules(locale)

/** Text of the interface, or a word an addon gives (a genre), in the chosen language. The English text is the key, `{name}` is replaced by its value. With a `count`, "one|several". */
export function t(text: string, values: Record<string, string | number> = {}) {
  const found = (french && Object.hasOwn(fr, text) && fr[text]) || text
  const [one, several = one] = 'count' in values ? found.split('|') : [found]
  const form = plural.select(Number(values.count)) === 'one' ? one : several
  return form.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''))
}
