import { fr } from './fr'

const french = globalThis.navigator?.language?.startsWith('fr') ?? false

export const locale = french ? 'fr' : 'en'

/** Text of the interface in the language of the device. The English text is the key, `{name}` is replaced by its value. */
export const t = (text: string, values: Record<string, string | number> = {}) =>
  ((french && fr[text]) || text).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''))
