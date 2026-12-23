import assert from 'node:assert/strict'
import test from 'node:test'
import { alongside, firstVideo, isOver, isSeen, markTitle, toggled, withTitle, updateProgress } from './progress'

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

test('watched: remembered, or before the episode to resume', () => {
  const episodes = ['a', 'b', 'c'].map((id, i) => ({ id, season: 1, episode: i + 1 }))
  assert.deepEqual(
    episodes.map((v) => isSeen(v.id, episodes, ['c'], 'b')),
    [true, false, true],
  )
  assert.ok(!isSeen('a', episodes, []))
  const meta = { id: 'x', type: 'movie' }
  assert.ok(isOver({ meta, video: { id: 'x' }, pos: 95, dur: 100 }) && !isOver({ meta, video: { id: 'x' }, pos: 0, dur: 0 }))
})

test('anime: the numbers IMDb gives to the episode are kept', () => {
  const videos = [{ id: 'kitsu:8671:1', season: 1, episode: 1, imdbSeason: 2, imdbEpisode: 1 }]
  assert.deepEqual(firstVideo({ id: 'kitsu:8671', type: 'series', videos })?.imdb, { season: 2, episode: 1 })
})

test('own lists: added first without the episodes, then taken away', () => {
  const [a, b] = ['a', 'b'].map((id) => ({ id, type: 'series', name: id, genre: ['Drama'], videos: [{ id: 'x', season: 1 }] }))
  const list = toggled(toggled([], a), b)
  assert.deepEqual(
    list.map((m) => [m.id, m.genres, m.videos]),
    [
      ['b', ['Drama'], undefined],
      ['a', ['Drama'], undefined],
    ],
  )
  assert.deepEqual(
    toggled(list, b).map((m) => m.id),
    ['a'],
  )
})

test('a watched series: every episode that is out, until a new one comes', () => {
  const videos = [
    { id: 's:0:1', season: 0, episode: 1 },
    { id: 's:1:1', season: 1, episode: 1 },
    { id: 's:1:2', season: 1, episode: 2 },
    { id: 's:1:3', season: 1, episode: 3, released: '2999-01-01' },
  ]
  const series = { id: 's', type: 'series', videos }
  const seen = markTitle(['x'], series, true)
  assert.deepEqual(seen, ['x', 's:1:1', 's:1:2', 's'])
  assert.deepEqual(markTitle(seen, series, false), ['x'])
  const more = { ...series, videos: [...videos, { id: 's:1:4', season: 1, episode: 4 }] }
  assert.deepEqual(withTitle(seen, more), ['x', 's:1:1', 's:1:2'])
  assert.equal(withTitle(seen, { id: 's', type: 'series' }), seen) // episodes unknown: nothing changes
  assert.deepEqual(markTitle(markTitle([], movie, true), movie, false), [])
})

test('watching along: it counts for them too, but never takes them back', () => {
  const videos = [1, 2, 3].map((episode) => ({ id: `s:1:${episode}`, season: 1, episode }))
  const meta = { id: 's', type: 'series', videos }
  const at = (episode: number, pos: number) => ({ meta, video: { id: `s:1:${episode}`, season: 1, episode }, pos, dur: 100 })
  const nobody = { progress: [], seen: [] }
  const half = alongside(nobody, at(1, 50))!
  assert.deepEqual([half.progress[0].pos, half.seen], [50, []])
  const done = alongside(half, at(1, 99))!
  assert.deepEqual([done.progress[0].video.id, done.seen], ['s:1:2', ['s:1:1']])
  assert.equal(alongside(done, at(1, 99)), undefined) // already seen
  assert.equal(alongside(half, at(1, 10))!.progress, half.progress) // further in the same episode
  const third = { progress: updateProgress([], at(3, 20)), seen: [] }
  assert.deepEqual(alongside(third, at(1, 99)), { progress: third.progress, seen: ['s:1:1'] }) // at a later episode
})
