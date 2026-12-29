import assert from 'node:assert/strict'
import test from 'node:test'
import {
  cinemaDates,
  collectionMetas,
  fetchStills,
  fetchTitle,
  fetchTitles,
  genreNames,
  knownFor,
  matchStills,
  readKey,
  titleInfo,
  titleMetas,
  tmdbCatalogs,
} from './tmdb'

test('pictures of the episodes: by place, never those of another date', () => {
  const episode = (id: string, released?: string) => ({ id, season: 2, released })
  const episodes = [episode('a', '2025-01-10T14:00:00Z'), episode('b', '2025-01-17T03:00:00Z'), episode('c', '2025-01-24'), episode('d')]
  const stills = [
    { air_date: '2025-01-10', still_path: '/1.jpg', runtime: 52, name: 'Alibi', overview: 'A.' },
    { air_date: '2025-01-16', still_path: '/2.jpg', name: 'Épisode 2', overview: '' },
    { air_date: '2025-01-31', still_path: '/3.jpg' },
    { air_date: '2025-02-07', still_path: '/4.jpg' },
  ]
  const w = 'https://image.tmdb.org/t/p/w500'
  assert.deepEqual(matchStills(episodes, stills), {
    a: { picture: `${w}/1.jpg`, runtime: '52 min', name: 'Alibi', overview: 'A.' },
    b: { picture: `${w}/2.jpg`, runtime: undefined, name: undefined, overview: undefined },
  })
  assert.deepEqual(matchStills(episodes, [{ air_date: '2025-01-10', still_path: null }]), {})
})

test('pictures of a season: only the seasons of TMDB that hold it are asked', async () => {
  const real = globalThis.fetch
  const asked: string[] = []
  const answer = (path: string) => {
    if (path.includes('/find/')) return { tv_results: [{ id: 7 }] }
    if (path.endsWith('/tv/7')) return { seasons: [0, 1, 2].map((n) => ({ season_number: n, episode_count: n === 1 ? 3 : 1 })) }
    return { episodes: [1, 2, 3].map((n) => ({ air_date: `2025-01-0${n}`, still_path: `/${n}.jpg` })) }
  }
  globalThis.fetch = (async (url: string) => {
    const { pathname } = new URL(url)
    asked.push(pathname)
    return Response.json(answer(pathname))
  }) as typeof fetch
  const episodes = [1, 2, 3].map((n) => ({ id: `e${n}`, season: n < 3 ? 1 : 2, released: `2025-01-0${n}` }))
  const found = await fetchStills('tt1', episodes, 2, 'k')
  assert.deepEqual(found, {
    e3: { picture: 'https://image.tmdb.org/t/p/w500/3.jpg', runtime: undefined, name: undefined, overview: undefined },
  })
  assert.deepEqual(asked.slice(2), ['/3/tv/7/season/1'])
  // The details, the other seasons of the same one and a second visit ask for nothing more.
  await Promise.all([fetchTitle('series', 'tt1', 'k'), fetchStills('tt1', episodes, 1, 'k'), fetchStills('tt1', episodes, 2, 'k')]).finally(
    () => (globalThis.fetch = real),
  )
  assert.equal(asked.length, 3)
})

test('collections: in the order of release, without the movies IMDb does not know', () => {
  const metas = collectionMetas([
    { id: 1, imdb_id: 'tt3', title: 'Announced', release_date: '' },
    { id: 2, imdb_id: 'tt2', title: 'Second', release_date: '2024-02-27', poster_path: '/b.jpg' },
    { id: 3, imdb_id: null, title: 'Unknown', release_date: '2022-01-01' },
    { id: 4, imdb_id: 'tt1', title: 'First', release_date: '2021-09-15' },
  ])
  assert.deepEqual(
    metas.map((m) => [m.id, m.releaseInfo, m.poster]),
    [
      ['tt1', '2021', 'https://images.metahub.space/poster/small/tt1/img'],
      ['tt2', '2024', 'https://image.tmdb.org/t/p/w342/b.jpg'],
      ['tt3', '', 'https://images.metahub.space/poster/small/tt3/img'],
    ],
  )
})

test('TMDB keys: the short one, or the access token that contains it', () => {
  const key = '0123456789abcdef0123456789abcdef'
  assert.equal(readKey(key), key)
  assert.equal(readKey(`eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ aud: key }))}.x`), key)
  assert.equal(readKey('eyJhbGciOiJIUzI1NiJ9.x.y'), undefined)
  assert.equal(readKey('abc'), undefined)
})

test('TMDB titles: what is empty stays out, the main role of a series is kept', () => {
  const info = titleInfo(
    { overview: '', tagline: '', origin_country: ['US'], aggregate_credits: { cast: [{ id: 7, name: 'A', roles: [{ character: 'B' }] }] } },
    'k',
  )
  assert.deepEqual([info.description, info.tagline, info.sagas], [undefined, undefined, []])
  const [{ titles, ...actor }] = info.cast!
  assert.deepEqual(actor, { name: 'A', role: 'B', photo: undefined })
  assert.match(titles!.url, /\/person\/7\/combined_credits\?/)
})

test('TMDB titles: a title left in a foreign language is not used', () => {
  const name = (title: string, original_title: string, original_language: string) =>
    titleInfo({ title, original_title, original_language }, 'k').name
  assert.equal(name('기생충', '기생충', 'ko'), undefined)
  assert.equal(name('Parasite', '기생충', 'ko'), 'Parasite')
})

test('TMDB catalogs: pages, genres and unknown genres', () => {
  const [first] = tmdbCatalogs('k', 'series')
  assert.equal(first.key, 'tmdb|series|trending')
  assert.equal(new URL(first.page!(37, 2)).searchParams.get('page'), '3') // titles left out do not count
  assert.equal(tmdbCatalogs('k').length, 6)
  const [comedy] = tmdbCatalogs('k', 'movie', genreNames('movie')[3])
  assert.equal(new URL(comedy.url).searchParams.get('with_genres'), '35')
  assert.deepEqual(tmdbCatalogs('k', 'movie', 'Sci-Fi'), [])
})

test('TMDB catalogs: series with their IMDb id, without those that have none', () => {
  const metas = titleMetas(
    [
      { id: 1, name: 'A', first_air_date: '2020-01-02', overview: '', genres: [{ id: 35 }, { id: 1 }], external_ids: { imdb_id: 'tt1' } },
      { id: 2, name: 'B', external_ids: { imdb_id: null } },
    ],
    'series',
  )
  assert.equal(metas.length, 1)
  const [{ id, type, name, releaseInfo, description, genres }] = metas
  assert.deepEqual([id, type, name, releaseInfo, description, genres?.length], ['tt1', 'series', 'A', '2020', undefined, 1])
})

test('TMDB catalogs: a title that fails does not empty the row, all of them do', async () => {
  const real = globalThis.fetch
  let down = false
  const asked: string[] = []
  globalThis.fetch = (async (url: string) => {
    const { pathname } = new URL(url)
    asked.push(pathname)
    if (pathname === '/3/discover/tv') return Response.json({ results: down ? [{ id: 3 }, { id: 4 }] : [{ id: 1 }, { id: 2 }] })
    if (down || pathname !== '/3/tv/1') return new Response('', { status: 500 })
    return Response.json({ id: 1, name: 'A', external_ids: { imdb_id: 'tt-row' } })
  }) as typeof fetch
  try {
    const { url } = tmdbCatalogs('k', 'series', genreNames('series')[2])[0]
    assert.deepEqual(
      (await fetchTitles(url)).map((m) => [m.id, m.type]),
      [['tt-row', 'series']],
    )
    const [again] = await fetchTitles(tmdbCatalogs('k', 'series', genreNames('series')[3])[0].url)
    assert.equal(again.name, 'A')
    assert.equal(asked.filter((path) => path === '/3/tv/1').length, 1) // the other catalog already had it
    await fetchTitle('series', 'tt-row', 'k')
    assert.ok(!asked.some((path) => path.includes('/find/'))) // the row already gave its number
    down = true
    await assert.rejects(fetchTitles(url))
  } finally {
    globalThis.fetch = real
  }
})

test('TMDB actors: best known first, once each, without the talk shows', () => {
  const cast = [
    { id: 1, media_type: 'movie' as const, character: 'A', vote_count: 5 },
    { id: 1, media_type: 'tv' as const, character: 'B', vote_count: 9 },
    { id: 1, media_type: 'tv' as const, character: 'C', vote_count: 9 },
    { id: 2, media_type: 'tv' as const, character: 'Self - Guest', vote_count: 99 },
  ]
  const order = (page: number) => knownFor(cast, page).map((c) => `${c.media_type}${c.id}`)
  assert.deepEqual(order(1), ['tv1', 'movie1'])
  assert.deepEqual(order(2), [])
  assert.equal(knownFor(cast.slice(3), 1).length, 1) // someone who only plays themselves
})

test('TMDB actors: movies and series are each asked at their own address', async () => {
  const real = globalThis.fetch
  globalThis.fetch = (async (url: string) => {
    const { pathname } = new URL(url)
    if (pathname.startsWith('/3/person/'))
      return Response.json({
        cast: [
          { id: 11, media_type: 'tv', vote_count: 2 },
          { id: 12, media_type: 'movie', vote_count: 1 },
        ],
      })
    return Response.json({ id: 1, title: pathname, external_ids: { imdb_id: `tt${pathname.at(-1)}` } })
  }) as typeof fetch
  try {
    const { cast } = titleInfo({ credits: { cast: [{ id: 7, name: 'A' }] } }, 'k')
    assert.deepEqual(
      (await fetchTitles(cast![0].titles!.url)).map((m) => [m.type, m.name]),
      [
        ['series', '/3/tv/11'],
        ['movie', '/3/movie/12'],
      ],
    )
  } finally {
    globalThis.fetch = real
  }
})

test('TMDB catalogs: every genre at once', () => {
  assert.equal(new URL(tmdbCatalogs('k', 'movie', '')[0].url).searchParams.has('with_genres'), false)
})

test('TMDB dates: first in cinemas and first at home, of all countries, without the premieres', () => {
  const on = (type: number, day: string) => ({ type, release_date: `${day}T00:00:00.000Z` })
  const results = [
    { release_dates: [on(1, '2026-10-01'), on(3, '2026-12-10')] },
    { release_dates: [on(4, '2027-02-01'), on(2, '2026-12-03')] },
  ]
  assert.deepEqual(cinemaDates({ release_dates: { results } }), {
    from: on(2, '2026-12-03').release_date,
    until: on(4, '2027-02-01').release_date,
  })
  assert.equal(cinemaDates({ release_dates: { results: [{ release_dates: [on(4, '2026-12-03')] }] } }), undefined)
  assert.equal(cinemaDates({}), undefined)
})
