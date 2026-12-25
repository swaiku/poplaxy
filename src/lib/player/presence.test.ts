import assert from 'node:assert/strict'
import test from 'node:test'
import { startOf, watching } from './presence'

const movie = { id: 'tt1', type: 'movie', name: 'Sintel', poster: 'https://a.b/my-key/tt1.jpg' }

const times = { start: 1000, end: 61000 }

test('discord: a movie, with a line below when there is one', () => {
  const shown = watching(movie, '', times)
  assert.equal(shown.details, 'Sintel')
  assert.deepEqual(shown.timestamps, times)
  assert.ok(!('state' in shown))
  assert.equal(watching(movie, 'S1 E2 · Name', times).state, 'S1 E2 · Name')
})

test('discord: the poster is never the one of the addon', () => {
  assert.equal(watching(movie, '', times).assets.large_image, 'https://images.metahub.space/poster/small/tt1/img')
  assert.match(watching({ ...movie, id: 'kitsu:1' }, '', times).assets.large_image, /icon\.png$/)
})

test('discord: texts have from 2 to 128 characters', () => {
  assert.equal(watching({ ...movie, name: 'M' }, '', times).details.length, 2)
  assert.equal(watching({ ...movie, name: 'a'.repeat(200) }, '', times).details.length, 128)
})

test('discord: the start only moves after a pause or a jump', () => {
  const now = 1_000_000
  const start = startOf(0, 10, now)
  assert.equal(start, now - 10_000)
  assert.equal(startOf(start, 10.25, now + 300), start)
  assert.equal(startOf(start, 100, now + 300), now + 300 - 100_000)
})
