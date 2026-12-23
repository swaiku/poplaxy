import assert from 'node:assert/strict'
import test from 'node:test'
import { addRecent, mergeResults, realFirst } from './search'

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

test('results without a poster go last, and away without a year', () => {
  const base = { id: 'tt1', type: 'movie' }
  const found = [
    { meta: { ...base, name: 'project' }, poster: false },
    { meta: { ...base, name: 'fan video', releaseInfo: '2015' }, poster: false },
    { meta: { ...base, name: 'movie', releaseInfo: '2010' }, poster: true },
    { meta: { ...base, name: 'no year' }, poster: true },
  ]
  assert.deepEqual(
    realFirst(found).map((m) => m.name),
    ['movie', 'no year', 'fan video'],
  )
})

test('an anime already there under its IMDb id is a duplicate', () => {
  const kitsu = [
    { id: 'kitsu:11', imdb_id: 'tt1', name: 'Naruto' },
    { id: 'kitsu:960', name: 'Naruto OVA' },
  ]
  assert.deepEqual(
    mergeResults([kitsu, [{ id: 'tt1', imdb_id: 'tt1', name: 'Naruto' }]], 'x').map((m) => m.id),
    ['tt1', 'kitsu:960'],
  )
})
