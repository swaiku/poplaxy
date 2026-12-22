import assert from 'node:assert/strict'
import test from 'node:test'
import { firstVideo, updateProgress } from './progress'

const movie = { id: 'f', type: 'movie' }

test('progress: resume, finished movie, next episode', () => {
  assert.equal(updateProgress([], { meta: movie, video: { id: 'f' }, pos: 50, dur: 100 })[0].pos, 50)
  assert.deepEqual(updateProgress([], { meta: movie, video: { id: 'f' }, pos: 95, dur: 100 }), [])
  const videos = [
    { id: 's:0:1', season: 0, episode: 1 },
    { id: 's:2:1', season: 2, episode: 1, released: '2030-01-01' },
    { id: 's:1:2', season: 1, episode: 2, released: '2020-01-01' },
    { id: 's:1:1', season: 1, episode: 1 },
  ]
  const series = { id: 's', type: 'series', videos }
  const now = Date.parse('2026-01-01')
  assert.equal(updateProgress([], { meta: series, video: { id: 's:1:1' }, pos: 99, dur: 100 }, now)[0].video.id, 's:1:2')
  assert.deepEqual(updateProgress([], { meta: series, video: { id: 's:1:2' }, pos: 99, dur: 100 }, now), [])
})

test('progress: the credits count as the end', () => {
  assert.deepEqual(updateProgress([], { meta: movie, video: { id: 'f' }, pos: 85, dur: 100, credits: 80 }), [])
  assert.equal(updateProgress([], { meta: movie, video: { id: 'f' }, pos: 95, dur: 100, credits: 97 }).length, 1)
})

test('what to play: the movie, or the first episode that is not a special', () => {
  assert.deepEqual(firstVideo({ id: 'tt1', type: 'movie' }), { id: 'tt1' })
  const videos = [
    { id: 's:0:1', season: 0, episode: 1 },
    { id: 's:1:1', season: 1, number: 1 },
  ]
  assert.equal(firstVideo({ id: 's', type: 'series', videos })?.id, 's:1:1')
  assert.equal(firstVideo({ id: 's', type: 'series' }), undefined)
})
