import assert from 'node:assert/strict'
import test from 'node:test'
import { addRecent, mergeResults } from './search'

test('search: relevance, duplicates, recent queries', () => {
  const m = (id: string, name: string) => ({ id, name })
  const films = [m('1', 'Planète Dune'), m('2', 'Dune : partie 2'), m('3', 'Dune')]
  const series = [m('4', 'Dune: Prophecy'), m('3', 'Dune'), m('5', 'Été')]
  assert.deepEqual(
    mergeResults([films, series], 'DUNE').map((x) => x.id),
    ['3', '1', '4', '2', '5'],
  )
  assert.equal(mergeResults([films, series], 'ete')[0].id, '5')
  assert.equal(mergeResults([[m('1', 'Matrix of Evil'), m('2', 'The Matrix')]], 'matrix')[0].id, '2')
  assert.deepEqual(mergeResults([], 'x'), [])
  assert.deepEqual(addRecent(['dune', 'été'], 'Ete'), ['Ete', 'dune'])
})
