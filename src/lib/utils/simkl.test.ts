import assert from 'node:assert/strict'
import test from 'node:test'
import type { Meta, ProgressEntry } from '$lib/types'
import {
  applyLibrary,
  applyRatings,
  applyRemovals,
  applySessions,
  byTitle,
  changes,
  historyBody,
  idsOf,
  isEmpty,
  listBody,
  moved,
  NOTHING_KNOWN,
  placeBody,
  removeBody,
  removedIds,
  removedPause,
  removedRatings,
  resumedBody,
  ratingBody,
  sentDrops,
  sentIds,
  sentPause,
  sentPlans,
  sentRatings,
  sentResumed,
  shelve,
  unshelve,
  unratedBody,
  type Library,
  type Local,
  type Session,
} from './simkl'

const NOW = Date.parse('2026-12-30T12:00:00Z')
const HOUR = 3600 * 1000
const ago = (hours: number) => new Date(NOW - hours * HOUR).toISOString()
const NOTHING: Local = { progress: [], seen: [], watchlist: [], dropped: [], ratings: [] }
const title = (id: string, type = 'series'): Meta => ({ id, type, name: id })
const started = (id: string, video: string, share: number, hours = 1): ProgressEntry => {
  const [, season, episode] = video.split(':').map(Number)
  return {
    meta: title(id, season ? 'series' : 'movie'),
    video: { id: video, season, episode },
    pos: share * 60,
    dur: 6000,
    at: NOW - hours * HOUR,
  }
}
const episodes = (...numbers: number[]) => numbers.map((number) => ({ number, watched_at: ago(100 - number) }))
const show = (status: string, ...seen: number[]): Library => ({
  shows: [
    {
      ...{ status, last_watched_at: ago(1), watched_episodes_count: seen.length },
      show: { title: 'Lanterns', year: 2020, ids: { simkl: 1, imdb: 'tt1' } },
      seasons: [{ number: 1, episodes: episodes(...seen) }],
    },
  ],
})
const film = (status: string): Library => ({ movies: [{ status, movie: { title: 'Ember', ids: { simkl: 2, imdb: 'tt2' } } }] })
const pull = (local: Local, library: Library, known = NOTHING_KNOWN) => applyLibrary({ local, known }, library, NOW)

test('simkl, first time: both sides are added up, nothing is lost', () => {
  const both = pull(
    { ...NOTHING, seen: ['tt9', 'tt1:1:1'], watchlist: [title('tt7', 'movie')] },
    { ...show('watching', 1, 2), ...film('plantowatch') },
  )
  assert.deepEqual(both.local.seen, ['tt9', 'tt1:1:1', 'tt1:1:2'])
  assert.deepEqual(
    both.local.watchlist.map((m) => m.id),
    ['tt2', 'tt7'],
  )
  const c = changes(both.local, both.known, NOW)
  assert.deepEqual([c.watched, c.unwatched, c.planned.map((m) => m.id), c.unplanned], [['tt9'], [], ['tt7'], []])
})

test('simkl: a removal goes the right way, on either side', () => {
  const both = pull(NOTHING, { ...show('watching', 1, 2), ...film('completed') })
  // here
  const here = { ...both.local, seen: both.local.seen.filter((id) => id !== 'tt1:1:2') }
  assert.deepEqual(changes(here, both.known, NOW).unwatched, ['tt1:1:2'])
  assert.ok(isEmpty(changes({ ...here, progress: [] }, removedIds(both.known, ['tt1:1:2']), NOW)))
  // there
  const there = applyLibrary(both, show('watching', 1), NOW)
  assert.deepEqual(there.local.seen, ['tt1:1:1', 'tt2'])
  assert.deepEqual(applyRemovals(there, { shows: [{ show: { ids: { simkl: 1 } } }] }).local.seen, ['tt1:1:1'])
})

test('simkl: what was just sent and taken back does not return', () => {
  const known = sentIds(NOTHING_KNOWN, ['tt1:1:1'])
  const both = pull(NOTHING, show('watching', 1), known)
  assert.deepEqual(both.local.seen, [])
  assert.deepEqual(changes(both.local, both.known, NOW).unwatched, ['tt1:1:1'])
})

test('simkl: an answer without all the episodes takes none away', () => {
  const both = pull(NOTHING, show('watching', 1, 2))
  const cut = show('watching', 1)
  cut.shows![0].watched_episodes_count = 2
  assert.deepEqual(applyLibrary(both, cut, NOW).local.seen, ['tt1:1:1', 'tt1:1:2'])
  assert.deepEqual(applyLibrary(both, { shows: [{ ...cut.shows![0], status: 'completed', seasons: undefined }] }, NOW).local.seen.length, 3)
})

test('simkl: a series seen up to the end is not sent as a movie, nor removed whole when an episode comes out', () => {
  const both = pull(NOTHING, show('completed', 1, 2))
  assert.deepEqual(both.local.seen, ['tt1:1:1', 'tt1:1:2', 'tt1'])
  assert.ok(isEmpty(changes(both.local, both.known, NOW)))
  const later = { ...both.local, seen: ['tt1:1:1', 'tt1:1:2'] }
  assert.deepEqual(changes(later, both.known, NOW).unwatched, [])
  // Known as complete here only: without its episodes, it must not be left behind as a movie.
  const own = pull({ ...NOTHING, seen: ['tt1:1:1', 'tt1'] }, show('watching', 1))
  assert.deepEqual(applyRemovals(own, {}).local.seen, [])
})

test('simkl: an anime is the same on its IMDb page and on its Kitsu page', () => {
  const library: Library = {
    anime: [
      {
        ...{ status: 'completed', anime_type: 'tv', watched_episodes_count: 1 },
        show: { title: 'Kite', ids: { simkl: 3, imdb: 'tt3', kitsu: '30' } },
        seasons: [{ number: 1, episodes: [{ number: 1, watched_at: ago(2), tvdb: { season: 2, episode: 1 } }] }],
      },
    ],
  }
  const { local, known } = pull(NOTHING, library)
  assert.deepEqual(local.seen, ['tt3:2:1', 'kitsu:30:1', 'kitsu:30']) // the season is over, not the series
  assert.ok(isEmpty(changes(local, known, NOW)))
  // Already there: adding its other page to the list must not send it back to those to watch.
  assert.deepEqual(changes({ ...local, watchlist: [title('kitsu:30')] }, known, NOW).planned, [])
})

test('simkl: a title of the list goes away when it is dropped, not when it is started', () => {
  const both = pull(NOTHING, film('plantowatch'))
  assert.equal(applyLibrary(both, film('completed'), NOW).local.watchlist.length, 1)
  assert.equal(applyLibrary(both, film('dropped'), NOW).local.watchlist.length, 0)
  const removed = changes({ ...both.local, watchlist: [] }, both.known, NOW)
  assert.deepEqual(removeBody(removed.unplanned, both.known), { movies: [{ ids: { simkl: 2 } }], shows: [] })
  // One Simkl gives without an id the app knows was never in the list: it stays there.
  const unknown = pull(NOTHING, { movies: [{ status: 'plantowatch', movie: { title: 'X', ids: { simkl: 5 } } }] })
  assert.deepEqual([unknown.local.watchlist, changes(unknown.local, unknown.known, NOW).unplanned], [[], []])
})

test('simkl: an episode finished elsewhere moves "Continue watching" along', () => {
  const local = { ...NOTHING, progress: [started('tt1', 'tt1:1:1', 40), started('tt2', 'tt2', 50)] }
  const { progress } = pull(local, { ...show('watching', 1, 2), ...film('completed') }).local
  assert.deepEqual(
    progress.map((e) => [e.video.id, e.waiting]),
    [['tt1:1:2', NOW]],
  )
  assert.equal(pull(NOTHING, show('watching', 1)).local.progress.length, 1)
  const old = show('watching', 1)
  old.shows![0].last_watched_at = ago(24 * 200)
  assert.equal(pull(NOTHING, old).local.progress.length, 1) // left for long, but still being watched on Simkl
  // Connected again: what was seen is already here, its next episode is not.
  const again = { ...NOTHING, seen: ['tt1:1:1'] }
  assert.equal(pull(again, old).local.progress[0].video.id, 'tt1:1:1')
  assert.equal(pull({ ...again, dropped: [title('tt1')] }, old).local.progress.length, 0)
  // Another episode than the one that is open here.
  assert.equal(pull({ ...NOTHING, progress: [started('tt1', 'tt1:1:5', 40)] }, show('watching', 1)).local.progress[0].video.id, 'tt1:1:5')
})

const session = (progress: number, hours: number): Session => ({
  ...{ id: 77, progress, paused_at: ago(hours) },
  ...{ show: { title: 'Lanterns', ids: { simkl: 1, imdb: 'tt1' } }, episode: { season: 1, number: 4, title: 'Dusk' } },
})
test('simkl: the most recent place wins', () => {
  const resumed = applySessions({ local: NOTHING, known: NOTHING_KNOWN }, [session(41, 1)], NOW)
  const [entry] = resumed.local.progress
  assert.deepEqual([entry.video.id, entry.pos, entry.dur, entry.percent, entry.video.name], ['tt1:1:4', 41, 100, true, 'Dusk'])
  assert.ok(isEmpty(changes(resumed.local, resumed.known, NOW)))
  const newer = { ...NOTHING, progress: [started('tt1', 'tt1:1:4', 60, 1)] }
  const kept = applySessions({ local: newer, known: NOTHING_KNOWN }, [session(41, 5)], NOW)
  assert.equal(kept.local.progress[0].dur, 6000)
  assert.equal(changes(kept.local, kept.known, NOW).paused.length, 1)
})

test('simkl: the place this device sent comes back rounded, and changes nothing', () => {
  const local = { ...NOTHING, progress: [started('tt1', 'tt1:1:4', 41.8, 2)] }
  const known = sentPause(NOTHING_KNOWN, local.progress[0])
  const back = applySessions({ local, known }, [session(41, 1)], NOW)
  assert.equal(back.local.progress[0].dur, 6000)
  assert.ok(isEmpty(changes(back.local, back.known, NOW)))
})

test('simkl: a place that is gone: removed elsewhere, or forgotten by Simkl after a week', () => {
  const at = (hours: number) => {
    const local = { ...NOTHING, progress: [started('tt1', 'tt1:1:4', 41, hours)] }
    return applySessions({ local, known: sentPause(NOTHING_KNOWN, local.progress[0], 77) }, [], NOW)
  }
  assert.equal(at(5).local.progress.length, 0)
  const old = at(24 * 8)
  assert.equal(old.local.progress.length, 1)
  assert.ok(isEmpty(changes(old.local, old.known, NOW)))
  const known = sentPause(NOTHING_KNOWN, started('tt1', 'tt1:1:4', 41), 77)
  assert.deepEqual(changes(NOTHING, known, NOW).ended, [{ video: 'tt1:1:4', id: 77 }])
})

test('simkl: what is sent', () => {
  assert.deepEqual([idsOf('tt1'), idsOf('kitsu:30:4'), idsOf('libre:1')], [{ imdb: 'tt1' }, { kitsu: '30' }, undefined])
  assert.deepEqual(historyBody(['tt1:1:1', 'tt1:1:2', 'tt1:2:1', 'tt2', 'kitsu:30:4', 'kitsu:31']), {
    shows: [
      {
        ...{ ids: { imdb: 'tt1' }, use_tvdb_anime_seasons: true },
        seasons: [
          { number: 1, episodes: [{ number: 1 }, { number: 2 }] },
          { number: 2, episodes: [{ number: 1 }] },
        ],
      },
    ],
    movies: [{ ids: { imdb: 'tt2' } }],
    anime: [
      { ids: { kitsu: '30' }, episodes: [{ number: 4 }] },
      { ids: { kitsu: '31' }, episodes: [{ number: 1 }] },
    ],
  })
  assert.deepEqual(historyBody(['tt2'], true).movies, [{ ids: { imdb: 'tt2' }, watched_at: '1970-01-01T00:00:01Z' }])
  assert.deepEqual(listBody([title('tt2', 'movie')], 'plantowatch').movies, [{ to: 'plantowatch', ids: { imdb: 'tt2' } }])
  assert.deepEqual(placeBody(started('tt1', 'tt1:1:4', 41.234)), {
    ...{ progress: 41.23, show: { ids: { imdb: 'tt1' } }, episode: { season: 1, number: 4 } },
  })
  assert.deepEqual(placeBody(started('tt2', 'tt2', 50)), { progress: 50, movie: { ids: { imdb: 'tt2' } } })
  assert.deepEqual(
    byTitle(Array.from({ length: 60 }, (_, i) => `tt${i + 1}`)).map((b) => b.length),
    [50, 10],
  )
})

test('simkl: a video that started again tells where it stops, even if it did not move', () => {
  const local = { ...NOTHING, progress: [started('tt1', 'tt1:1:4', 41)] }
  const known = sentPause(NOTHING_KNOWN, local.progress[0], 77)
  assert.ok(isEmpty(changes(local, known, NOW)))
  assert.equal(changes(local, removedPause(known, 'tt1:1:4'), NOW).paused.length, 1) // starting takes the place away on Simkl
})

test('simkl: ids it cannot know stay here, and nothing is sent twice', () => {
  const local = { ...NOTHING, seen: ['libre:1', 'tt2'], watchlist: [title('libre:2'), title('tt5')] }
  const c = changes(local, NOTHING_KNOWN, NOW)
  assert.deepEqual([c.watched, c.planned.map((m) => m.id)], [['tt2'], ['tt5']])
  assert.ok(isEmpty(changes(local, sentPlans(sentIds(NOTHING_KNOWN, c.watched), c.planned), NOW)))
})

test('simkl: only what moved is asked for', () => {
  const before = { tv_shows: { watching: 'a', playback: 'a', removed_from_list: 'a' } }
  assert.deepEqual(moved(before, before), { lists: false, removed: false, rated: false, paused: false })
  assert.deepEqual(moved(before, { tv_shows: { ...before.tv_shows, playback: 'b' } }), {
    lists: false,
    removed: false,
    rated: false,
    paused: true,
  })
  assert.deepEqual(moved(undefined, before), { lists: true, removed: false, rated: false, paused: true })
})

test('simkl: giving up on a title goes both ways', () => {
  const watching = pull(NOTHING, show('watching', 1))
  const here = { ...watching.local, progress: [], dropped: [title('tt1')] }
  assert.deepEqual(
    changes(here, watching.known, NOW).dropped.map((m) => m.id),
    ['tt1'],
  )
  assert.ok(isEmpty(changes(here, sentDrops(watching.known, here.dropped), NOW)))
  assert.deepEqual(listBody(here.dropped, 'dropped').shows, [{ to: 'dropped', ids: { imdb: 'tt1' } }])
  // elsewhere: it leaves "Continue watching"
  const known = { ...watching.known, activities: {} }
  const there = applyLibrary({ local: { ...watching.local, progress: [started('tt1', 'tt1:1:2', 40)] }, known }, show('dropped', 1), NOW)
  assert.deepEqual([there.local.progress, there.local.dropped.map((m) => m.id), there.local.seen], [[], ['tt1'], ['tt1:1:1']])
  assert.ok(isEmpty(changes(there.local, there.known, NOW)))
  assert.deepEqual(applyLibrary(there, show('watching', 1), NOW).local.dropped, [])
  // played again here
  const again = changes({ ...there.local, dropped: [] }, there.known, NOW).resumed
  assert.deepEqual(resumedBody(again).shows, [{ to: 'watching', ids: { simkl: 1 } }])
  assert.ok(isEmpty(changes({ ...there.local, dropped: [] }, sentResumed(there.known, again), NOW)))
})

test('simkl: a title to watch that is given up on is not removed from the account', () => {
  const both = pull(NOTHING, film('plantowatch'))
  const c = changes({ ...both.local, watchlist: [], dropped: [title('tt2', 'movie')] }, both.known, NOW)
  assert.deepEqual([c.unplanned, c.dropped.map((m) => m.id)], [[], ['tt2']])
})

test('simkl, first time: what is being watched here is not given up on', () => {
  const both = pull({ ...NOTHING, progress: [started('tt1', 'tt1:1:2', 40)] }, show('dropped', 1))
  assert.deepEqual([both.local.progress.length, both.local.dropped.length], [1, 0])
})

test('simkl: a movie already seen stays seen when it is given up on', () => {
  assert.deepEqual(changes({ ...NOTHING, seen: ['tt2'], dropped: [title('tt2', 'movie')] }, NOTHING_KNOWN, NOW).dropped, [])
})

const rated = (user_rating: number | null, hours = 1): Library => ({
  movies: [{ ...film('completed').movies![0], user_rating, user_rated_at: user_rating ? ago(hours) : null }],
})
const mine = (rating: number, hours: number) => ({ id: 'tt2', type: 'movie', rating, at: NOW - hours * HOUR })
const rate = (local: Local, library: Library, known = NOTHING_KNOWN) => applyRatings(pull(local, library, known), library)
test('simkl: ratings go both ways, the most recent one wins', () => {
  const both = rate(NOTHING, rated(8))
  assert.deepEqual(
    both.local.ratings.map((r) => [r.id, r.type, r.rating]),
    [['tt2', 'movie', 8]],
  )
  assert.ok(isEmpty(changes(both.local, both.known, NOW)))
  assert.equal(rate({ ...NOTHING, ratings: [mine(5, 9)] }, rated(8)).local.ratings[0].rating, 8)
  const newer = rate({ ...NOTHING, ratings: [mine(5, 0)] }, rated(8))
  assert.deepEqual(
    changes(newer.local, newer.known, NOW).rated.map((r) => r.rating),
    [5],
  )
  // back from Simkl
  const sent = { local: newer.local, known: sentRatings(newer.known, newer.local.ratings) }
  const back = applyRatings(sent, rated(5, 0))
  assert.deepEqual([back.local.ratings, isEmpty(changes(back.local, back.known, NOW))], [newer.local.ratings, true])
  // sent, then taken away before it came back
  const undone = applyRatings({ ...sent, local: { ...sent.local, ratings: [] } }, rated(5, 0))
  assert.deepEqual([undone.local.ratings, changes(undone.local, undone.known, NOW).unrated], [[], ['tt2']])
  // taken away
  assert.deepEqual(applyRatings(both, rated(null)).local.ratings, [])
  const away = { ...both.local, ratings: [] }
  assert.deepEqual(changes(away, both.known, NOW).unrated, ['tt2'])
  assert.deepEqual(unratedBody(['tt2'], both.known), { movies: [{ ids: { imdb: 'tt2' } }], shows: [] })
  assert.ok(isEmpty(changes(away, removedRatings(both.known, ['tt2']), NOW)))
  // what was seen is not lost with a new rating
  assert.deepEqual(applyLibrary(both, rated(9), NOW).local.seen, ['tt2'])
  assert.deepEqual(ratingBody([mine(5, 0)]).movies, [{ rating: 5, rated_at: ago(0), ids: { imdb: 'tt2' } }])
})

test('simkl: a series taken out of "Continue watching" is put on hold, and does not come back', () => {
  const both = pull(NOTHING, show('watching', 1))
  assert.deepEqual(changes({ ...both.local, progress: [] }, both.known, NOW).shelved, []) // only when asked for by hand
  const known = shelve(both.known, ['tt1'])
  assert.deepEqual(changes(both.local, known, NOW).shelved, []) // started again since
  assert.deepEqual(unshelve(known, both.local.progress).shelved, [])

  const local = { ...both.local, progress: [] }
  const { shelved } = changes(local, known, NOW)
  assert.deepEqual(resumedBody(shelved).shows, [{ to: 'hold', ids: { simkl: 1 } }])
  const sent = unshelve(sentResumed(known, shelved), [])
  assert.deepEqual([sent.shelved, isEmpty(changes(local, sent, NOW))], [[], true])
  assert.deepEqual(pull(local, show('hold', 1)).local.progress, []) // everything read again
  assert.deepEqual(applyLibrary(both, show('hold', 1), NOW).local.progress, []) // on another device
  assert.deepEqual(applyLibrary(both, show('hold', 1), NOW).local.seen, ['tt1:1:1'])
})
