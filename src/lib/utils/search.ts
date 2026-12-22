import type { Meta } from '$lib/types'

export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

// English and French articles.
const noArticle = (s: string) => plain(s).replace(/^(the|an?|les?|la|une?) |^l['’]/, '')

// Takes titles from each addon in turn. Only an exact title (article ignored) goes first:
// the rest keeps the relevance order of the addon.
export function mergeResults<M extends Pick<Meta, 'id' | 'name'>>(lists: M[][], query: string) {
  const q = noArticle(query)
  const longest = Math.max(0, ...lists.map((l) => l.length))
  const inTurn = Array.from({ length: longest }, (_, i) => lists.flatMap((list) => list[i] ?? [])).flat()
  const named = inTurn.filter((m) => m.name)
  const firstPlace = new Map(named.map((m, i) => [m.id, i] as const).toReversed()) // the first occurrence is written last, so it wins
  const mixed = named.filter((m, i) => firstPlace.get(m.id) === i)
  const other = (m: M) => Number(noArticle(m.name) !== q)
  return mixed.toSorted((a, b) => other(a) - other(b))
}

const RECENT = 8
export const addRecent = (list: string[], query: string) => [query, ...list.filter((x) => plain(x) !== plain(query))].slice(0, RECENT)
