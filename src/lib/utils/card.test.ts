import assert from 'node:assert/strict'
import test from 'node:test'
import type { Meta } from '$lib/types'
import { cardInfo, rankAt } from './card'

const now = Date.parse('2026-12-23')
const meta: Meta = {
  id: 'tt1',
  type: 'movie',
  name: 'A',
  imdbRating: '8.3',
  genres: ['Drama', 'War'],
  releaseInfo: '2026–',
  runtime: '120 min',
}

test('a poster only shows what was asked', () => {
  assert.deepEqual(cardInfo(meta, [], 1, now), { rank: undefined, release: undefined, rating: undefined, title: undefined, line: [] })
  assert.deepEqual(cardInfo(meta, ['runtime', 'rating', 'genre', 'year', 'rank'], 1, now), {
    ...{ rank: 1, release: undefined, rating: '8.3', title: undefined },
    line: ['Drama', '2026', '120 min'],
  })
  assert.deepEqual(cardInfo({ id: 'x', type: 'movie', name: 'B' }, ['genre', 'year', 'runtime', 'rating'], undefined, now).line, [])
})

test('kind, title, and the seasons already out', () => {
  const episode = (season: number, released = '2020-01-01') => ({ id: `${season}`, season, released })
  const seasons = (...videos: ReturnType<typeof episode>[]) =>
    cardInfo({ ...meta, type: 'series', videos }, ['seasons', 'kind', 'title'], undefined, now)
  assert.deepEqual(seasons(episode(0), episode(1), episode(1), episode(2), episode(3, '2027-05-01')).line, ['TV series', '2 seasons'])
  assert.deepEqual(seasons(episode(1)).line, ['TV series', '1 season'])
  assert.deepEqual(seasons().line, ['TV series'])
  assert.equal(seasons().title, 'A')
})

test('new and coming soon', () => {
  const release = (released?: string) => cardInfo({ ...meta, released }, ['release'], undefined, now).release
  assert.deepEqual(
    [release('2027-01-10'), release('2026-12-01'), release('2026-01-01'), release(), release('?')],
    ['soon', 'new', undefined, undefined, undefined],
  )
})

test('only the first ten of a popular catalog are ranked', () => {
  assert.deepEqual([rankAt(0, true), rankAt(9, true), rankAt(10, true), rankAt(0)], [1, 10, undefined, undefined])
})

test('in cinemas: until it can be watched at home', () => {
  const release = (cinema: Meta['cinema']) => cardInfo({ ...meta, released: '2026-12-01', cinema }, ['release'], undefined, now).release
  assert.equal(release({ from: '2026-12-01' }), 'cinema')
  assert.equal(release({ from: '2026-10-01', until: '2027-01-05' }), 'cinema')
  assert.equal(release({ from: '2026-12-01', until: '2026-12-20' }), 'new')
  assert.equal(release({ from: '2027-01-05' }), 'new') // not there yet
  assert.equal(release({ from: '2026-01-01' }), 'new') // too long ago to still be shown
  assert.equal(cardInfo({ ...meta, cinema: { from: '2026-12-01' } }, [], undefined, now).release, undefined)
})
