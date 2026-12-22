import type { Meta } from '$lib/types'

export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

// English and French articles.
const noArticle = (s: string) => plain(s).replace(/^(the|an?|les?|la|une?) |^l['’]/, '')

// Takes titles from each addon in turn. Only an exact title (article ignored) goes first:
// the rest keeps the relevance order of the addon.
export function mergeResults<M extends Pick<Meta, 'id' | 'name'>>(lists: M[][], query: string) {
  const q = noArticle(query)
  const seen = new Set<string>()
  const mixed: M[] = []
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) {
    for (const list of lists) {
      const m = list[i]
      if (!m?.name || seen.has(m.id)) continue
      seen.add(m.id)
      mixed.push(m)
    }
  }
  const other = (m: M) => Number(noArticle(m.name) !== q)
  return mixed.sort((a, b) => other(a) - other(b))
}

export const addRecent = (list: string[], query: string) => [query, ...list.filter((x) => plain(x) !== plain(query))].slice(0, 8)
