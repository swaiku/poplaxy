import assert from 'node:assert/strict'
import test from 'node:test'
import {
  alongside,
  around,
  firstVideo,
  isOver,
  losesPlace,
  markTitle,
  moveOn,
  parts,
  seenAmong,
  toggled,
  upcoming,
  withTitle,
  updateProgress,
  renamed,
} from './progress'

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
  const [waiting] = updateProgress([], { meta: series, video: { id: 's:1:2' }, pos: 99, dur: 100 }, now)
  assert.deepEqual([waiting.video.id, waiting.waiting], ['s:1:2', now + DAY])
})

test('a source that only plays from its beginning keeps the place reached before', () => {
  const list = updateProgress([], { meta: movie, video: { id: 'f' }, pos: 50, dur: 100 })
  assert.equal(losesPlace(list, { video: { id: 'f' }, pos: 10, dur: 100 }, false), true)
  assert.equal(losesPlace(list, { video: { id: 'f' }, pos: 60, dur: 100 }, false), false)
  assert.equal(losesPlace(list, { video: { id: 'f' }, pos: 10, dur: 100 }, true), false)
  const elsewhere = list.map((e) => ({ ...e, pos: 50, dur: 100, percent: true })) // half of the video, in %
  assert.equal(losesPlace(elsewhere, { video: { id: 'f' }, pos: 60, dur: 6000 }, false), true)
  assert.equal(losesPlace(list, { video: { id: 'g' }, pos: 10, dur: 100 }, false), false)
})

const DAY = 24 * 3600 * 1000

test('caught up: the series waits for its next episode, then comes back first', () => {
  const now = Date.parse('2026-01-01')
  const out = (hours: number) => new Date(now + hours * 3_600_000).toISOString()
  const videos = [
    { id: 's:1:1', season: 1, episode: 1, released: out(-9) },
    { id: 's:1:2', season: 1, episode: 2, released: out(5) },
  ]
  const series = { id: 's', type: 'series', name: 'Given', status: 'Continuing', videos }
  const end = (meta: object, list = updateProgress([], { meta: movie, video: { id: 'f' }, pos: 5, dur: 100 })) =>
    updateProgress(list, { meta: { ...series, ...meta }, video: { id: 's:1:1' }, pos: 99, dur: 100, source: { name: 'x' } }, now)

  assert.equal(upcoming(series, now)?.id, 's:1:2')
  const list = end({})
  assert.deepEqual(
    list.map((e) => [e.meta.id, e.waiting]),
    [
      ['f', undefined],
      ['s', now + 5 * 3_600_000],
    ],
  )
  assert.equal(moveOn(list, series, now)[1].video.id, 's:1:1') // not out yet
  const [entry] = moveOn(list, { ...series, name: 'Other' }, now + 5 * 3_600_000)
  assert.deepEqual(
    [entry.video.id, entry.waiting, entry.pos, entry.source, entry.meta.name],
    ['s:1:2', undefined, 0, { name: 'x' }, 'Given'],
  )

  const only = videos.slice(0, 1)
  assert.equal(end({ videos: only })[1].waiting, now + DAY) // nothing announced
  assert.equal(end({ videos: undefined })[1].waiting, now) // details unknown: asked again right away
  for (const status of ['Ended', 'finished']) assert.equal(end({ videos: only, status }).length, 1)
  assert.equal(end({ status: 'Ended' }).length, 2) // its last episodes are still to come
  assert.equal(moveOn(list, { ...series, videos: only, status: 'Ended' }, now).length, 1)
})

test('an episode that was already out does not go before what was watched since', () => {
  const videos = [1, 2].map((episode) => ({ id: `s:1:${episode}`, season: 1, episode, released: '2020-01-01' }))
  const at = Date.parse('2026-01-01')
  const recent = updateProgress([], { meta: movie, video: { id: 'f' }, pos: 5, dur: 100 }, at + 1000)
  const left = {
    meta: { id: 's', type: 'series', name: 's' },
    video: { id: 's:1:1', season: 1, episode: 1 },
    pos: 0,
    dur: 0,
    at,
    waiting: at,
  }
  const ids = (released: string) =>
    moveOn([...recent, left], { ...left.meta, videos: [videos[0], { ...videos[1], released }] }, at + 5 * 24 * 3_600_000).map(
      (e) => e.video.id,
    )
  assert.deepEqual(ids('2020-01-01'), ['f', 's:1:2'])
  assert.deepEqual(ids('2026-01-02'), ['s:1:2', 'f']) // a new one goes first
})

test('series that wait do not take the place of titles to resume', () => {
  let list: ReturnType<typeof updateProgress> = []
  const videos = [{ id: 'e', season: 1, episode: 1 }]
  for (let i = 0; i < 60; i++) {
    list = updateProgress(list, { meta: { id: `m${i}`, type: 'movie' }, video: { id: `m${i}` }, pos: 5, dur: 100 })
    list = updateProgress(list, { meta: { id: `s${i}`, type: 'series', videos }, video: { id: 'e' }, pos: 99, dur: 100 })
  }
  assert.deepEqual([list.filter((e) => e.waiting).length, list.filter((e) => !e.waiting).length], [50, 50])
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
    episodes.map((v) => seenAmong(episodes, ['c'], 'b').has(v.id)),
    [true, false, true],
  )
  assert.ok(!seenAmong(episodes, []).has('a'))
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

test('a long list is cut into parts, and a short one starts just before the current item', () => {
  const list = [1, 2, 3, 4, 5, 6, 7]
  assert.deepEqual(parts(list, 3), [[1, 2, 3], [4, 5, 6], [7]])
  assert.deepEqual(parts([], 3), [])
  assert.deepEqual(
    [0, 3, 6].map((index) => around(list, index, 3)),
    [
      [1, 2, 3],
      [3, 4, 5],
      [5, 6, 7],
    ],
  )
  assert.deepEqual(around([1, 2], 1, 3), [1, 2])
})

test('an episode takes the name in the language of the app, and keeps its own when there is none', () => {
  const infos = { 'a:1:1': { name: 'Le Départ' }, 'a:1:2': {} }
  assert.deepEqual(renamed({ id: 'a:1:1', season: 1, name: 'Departure' }, infos), { id: 'a:1:1', season: 1, name: 'Le Départ' })
  assert.equal(renamed({ id: 'a:1:2', name: 'Arrival' }, infos).name, 'Arrival')
  assert.equal(renamed({ id: 'a:1:3', name: 'Return' }, infos).name, 'Return')
})
