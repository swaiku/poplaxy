import assert from 'node:assert/strict'
import test from 'node:test'
import { itemMetas, mdblists, titleInfo, titleRatings } from './mdblist'

test('MDBList titles: written like those of the addons, without the ones IMDb does not know', () => {
  const [movie, show, ...rest] = itemMetas([
    {
      ...{ imdb_id: 'tt1', mediatype: 'movie', title: 'Ray Gunn', release_date: '2026-12-02', runtime: 120 },
      ...{ genre: ['science-fiction', 'war-politics'], ratings: [{ source: 'imdb', value: 8 }] },
      poster: 'https://image.tmdb.org/t/p/w200/a.jpg',
    },
    { imdb_id: 'tt2', mediatype: 'show', title: 'Bare', release_date: null, runtime: 5932, poster: null },
    { imdb_id: null, mediatype: 'show', title: 'Unknown' },
  ])
  assert.deepEqual([movie.type, movie.releaseInfo, movie.runtime, movie.imdbRating], ['movie', '2026', '120 min', '8.0'])
  assert.deepEqual([movie.genres, movie.poster], [['Sci-Fi', 'War Politics'], 'https://image.tmdb.org/t/p/w342/a.jpg'])
  assert.deepEqual(
    [show.type, show.runtime, show.imdbRating, show.poster],
    ['series', undefined, undefined, 'https://images.metahub.space/poster/small/tt2/img'],
  )
  assert.equal(rest.length, 0)
})

test('MDBList lists: ids are unique, a list of the account goes on after its first page', () => {
  const all = mdblists('k', [{ id: 7, name: 'Mine', media: 'show' }])
  assert.equal(new Set(all.map((l) => l.key)).size, all.length)
  const mine = all.at(-1)!
  assert.equal(mine.type, 'series')
  assert.match(mine.page!(100, 1), /lists\/7\/items\?apikey=k&.*&offset=100$/)
})

test('MDBList ratings: those it does not have stay empty', () => {
  const { tomatoes, letterboxd, metacritic } = titleRatings([
    { source: 'tomatoes', value: 83 },
    { source: 'letterboxd', value: 3.9 },
    { source: 'metacritic', value: null },
  ])
  assert.deepEqual([tomatoes, letterboxd, metacritic], ['83', '3.9', undefined])
})

test('MDBList titles: the series comes before the universe', () => {
  const { sagas, runtime, age } = titleInfo(
    {
      ...{ type: 'show', runtime: 4232, age_rating: null },
      franchises: [
        { kind: 'universe', list_id: 2, name: 'Universe' },
        { kind: 'collection', list_id: 1, name: 'Series' },
      ],
    },
    'k',
  )
  assert.deepEqual(
    sagas?.map((s) => s.url.match(/lists\/(\d)/)?.[1]),
    ['1', '2'],
  )
  assert.deepEqual([runtime, age], [undefined, undefined])
})
