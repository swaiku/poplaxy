import assert from 'node:assert/strict'
import test from 'node:test'
import { nowPlaying } from './media'

const movie = { id: 'tt1', type: 'movie', name: 'Sintel', poster: 'https://a.b/my-key/tt1.jpg' }

test('media: the title, and a poster that is never the one of the addon', () => {
  const art = 'https://images.metahub.space/poster/small/tt1/img'
  assert.deepEqual(nowPlaying(movie, 'S1 E2', true, false), { title: 'Sintel', line: 'S1 E2', art, next: true })
  assert.equal(nowPlaying({ ...movie, id: 'kitsu:1' }, '', false, false).art, '')
})

test('media: nothing about what a guest watches', () => {
  assert.deepEqual(nowPlaying(movie, 'S1 E2', true, true), { title: 'Poplaxy', line: '', art: '', next: true })
})
