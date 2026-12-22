export const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

const noArticle = (s) => plain(s).replace(/^(the|an?|les?|la|une?) |^l['’]/, '')

// Fusionne les listes des extensions en alternance. Seul un titre exact (article ignoré) passe devant :
// le reste garde l'ordre de pertinence de l'extension.
export function mergeResults(lists, query) {
  const q = noArticle(query)
  const seen = new Set()
  const mixed = []
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) {
    for (const list of lists) {
      const m = list[i]
      if (!m?.name || seen.has(m.id)) continue
      seen.add(m.id)
      mixed.push(m)
    }
  }
  const other = (m) => noArticle(m.name) !== q
  return mixed.sort((a, b) => other(a) - other(b))
}

export const addRecent = (list, query) => [query, ...list.filter((x) => plain(x) !== plain(query))].slice(0, 8)
