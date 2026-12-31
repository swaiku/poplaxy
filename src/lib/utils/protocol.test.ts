import assert from 'node:assert/strict'
import test from 'node:test'
import type { Manifest } from '$lib/types'
import {
  addonBase,
  brings,
  faces,
  logoOf,
  pressRatings,
  resourceUrl,
  supports,
  trailer,
  trailerLinks,
  wholeSeries,
  wideOf,
  years,
} from './protocol'

test('anime: the seasons are one series, a special or a movie stays apart', () => {
  const id = (more: object) => wholeSeries({ id: 'kitsu:2', type: 'series', name: 'Show 2', animeType: 'TV', imdb_id: 'tt1', ...more }).id
  assert.equal(id({}), 'tt1')
  for (const more of [{ animeType: 'OVA' }, { animeType: undefined }, { type: 'movie' }, { imdb_id: undefined }, { imdb_id: '../x' }])
    assert.equal(id(more), 'kitsu:2')
  assert.equal(id({ id: 'tt5' }), 'tt5')
})

test('addon addresses', () => {
  assert.equal(addonBase('stremio://a.b/cfg/manifest.json'), 'https://a.b/cfg')
  assert.throws(() => addonBase('http://a.b/manifest.json'))
  assert.throws(() => addonBase('https://a.b/'))
  assert.equal(
    resourceUrl('https://a.b', 'catalog', 'movie', 'top', { search: "l'été & co" }),
    "https://a.b/catalog/movie/top/search=l'%C3%A9t%C3%A9%20%26%20co.json",
  )
})

test('what an addon supports', () => {
  const m: Pick<Manifest, 'types' | 'idPrefixes' | 'resources'> = {
    types: ['movie'],
    idPrefixes: ['tt'],
    resources: ['meta', { name: 'stream', types: ['series'], idPrefixes: ['kitsu:'] }],
  }
  assert.equal(supports(m, 'meta', 'movie', 'tt1'), true)
  assert.equal(supports(m, 'meta', 'movie', 'x1'), false)
  assert.equal(supports(m, 'stream', 'series', 'kitsu:1'), true)
  assert.equal(supports(m, 'stream', 'movie', 'tt1'), false)
})

test('what an addon brings: a catalog that only searches is not a catalog to browse', () => {
  const search = { type: 'movie', id: 's', extra: [{ name: 'search', isRequired: true }] }
  assert.equal(brings({ resources: ['catalog'], catalogs: [search] }).length, 1)
  assert.equal(brings({ resources: ['catalog', 'meta'], catalogs: [search, { type: 'series', id: 'top' }] }).length, 3)
  assert.equal(brings({ resources: [{ name: 'stream' }, 'subtitles'], catalogs: [{ type: 'tv', id: 'x' }] }).length, 2)
})

test('actors of an addon: what is empty stays out', () => {
  assert.deepEqual(faces({}), [])
  assert.deepEqual(
    faces({
      app_extras: {
        cast: [
          { name: 'A', character: 'B', photo: 'https://a.b/c.jpg' },
          { name: 'D', character: '', photo: null },
        ],
      },
    }),
    [
      { name: 'A', role: 'B', photo: 'https://a.b/c.jpg' },
      { name: 'D', role: undefined, photo: undefined },
    ],
  )
})

test('years: no dash without an end year', () => {
  assert.deepEqual(
    ['2025–', '2019-', '2008–2013', 2008, undefined].map((releaseInfo) => years({ releaseInfo })),
    ['2025', '2019', '2008–2013', '2008', ''],
  )
})

test('trailer: a YouTube id or nothing', () => {
  assert.equal(trailer({ trailers: [{ source: 'x"&y' }, { source: 'U2Qp5pL3ovA' }] }), 'U2Qp5pL3ovA')
  assert.equal(trailer({ trailerStreams: [{ ytId: '84o1Q6fB20k' }] }), '84o1Q6fB20k')
  assert.equal(trailer({}), undefined)
  assert.deepEqual(trailerLinks({ links: [{ name: 'IMDb', url: 'x' }, { trailers: 'https://x/a.mp4' }, { trailers: 'file:///x' }] }), [
    'https://x/a.mp4',
  ])
})

test('review scores: the percentage of Rotten Tomatoes, not its average', () => {
  const b = (critic: string, score: string) => ({ by: { value: `http://www.wikidata.org/entity/${critic}` }, score: { value: score } })
  const bindings = [b('Q105584', '8.1/10'), b('Q105584', '87%'), b('Q150248', '74/100'), b('Q37312', '8.8/10')]
  assert.deepEqual(pressRatings({ results: { bindings } }), { tomatoes: '87', metacritic: '74' })
  assert.deepEqual(pressRatings(null), { tomatoes: undefined, metacritic: undefined })
})

test('a title that came with its poster only still has a wide picture and a logo', () => {
  assert.equal(wideOf({ id: 'tt1' }), 'https://images.metahub.space/background/medium/tt1/img')
  assert.equal(logoOf({ id: 'tt1' }), 'https://images.metahub.space/logo/medium/tt1/img')
  assert.equal(wideOf({ id: 'tt1', background: 'own' }), 'own')
  assert.equal(wideOf({ id: 'kitsu:1' }), undefined)
  assert.equal(wideOf({ id: 'tt1/../x' }), undefined)
})
