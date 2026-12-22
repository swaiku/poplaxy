// Protocole des addons Stremio : https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md

export function addonBase(input) {
  const url = input.trim().replace(/^stremio:\/\//i, 'https://')
  // shortcut: https uniquement (contenu mixte bloqué par le navigateur), passer par un fetch natif pour un addon du réseau local
  if (!/^https:\/\/.+\/manifest\.json$/i.test(url)) throw new Error("L'adresse doit commencer par https:// et finir par /manifest.json")
  return url.slice(0, -'/manifest.json'.length)
}

export function resourceUrl(base, resource, type, id, extra) {
  const args = extra ? '/' + Object.entries(extra).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&') : ''
  return `${base}/${resource}/${encodeURIComponent(type)}/${encodeURIComponent(id)}${args}.json`
}

export function supports(manifest, resource, type, id) {
  const r = manifest.resources?.find((x) => (x.name ?? x) === resource)
  if (!r) return false
  const types = r.types ?? manifest.types ?? []
  const prefixes = r.idPrefixes ?? manifest.idPrefixes
  return types.includes(type) && (!prefixes?.length || prefixes.some((p) => id.startsWith(p)))
}

export const extraNames = (c) => c.extra?.map((e) => e.name) ?? c.extraSupported ?? []
export const requiredExtras = (c) => c.extra?.filter((e) => e.isRequired).map((e) => e.name) ?? c.extraRequired ?? []
