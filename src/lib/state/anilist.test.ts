import assert from 'node:assert/strict'
import test from 'node:test'
import {
  animeCatalogs,
  animeGenres,
  animeMeta,
  animeState,
  fetchAnimeInfo,
  inReleaseOrder,
  related,
  watchOrder,
  type Media,
  platformsOf,
} from './anilist'

const media = (id: number, more: Partial<Media> = {}): Media => ({ id, format: 'TV', title: { english: `T${id}` }, ...more })

test('anime catalogs: the season of the day, the genres of AniList only', () => {
  const home = animeCatalogs(undefined, new Date(2026, 11, 23))
  const asked = new URL(home[1].url).searchParams
  assert.deepEqual([asked.get('season'), asked.get('seasonYear')], ['FALL', '2026'])
  assert.equal(new URL(animeCatalogs(animeGenres[0])[0].url).searchParams.get('genre'), 'Action')
  assert.equal(new URL(home[0].page!(30, 1)).searchParams.get('page'), '2')
  assert.equal(animeCatalogs('').length, 3)
  assert.deepEqual(animeCatalogs('Western'), [])
})

test('anime ids: IMDb first, except for a special, which is mixed there with its series', () => {
  const special = { imdb: 'tt1', kitsu: 5, 'thetvdb-season': 0 }
  assert.equal(animeMeta(media(1), { imdb: 'tt1', kitsu: 4, 'thetvdb-season': 2 }, true)?.id, 'tt1')
  assert.equal(animeMeta(media(1), special, true)?.id, 'kitsu:5')
  assert.equal(animeMeta(media(1), special, false)?.id, 'tt1')
  assert.equal(animeMeta(media(1), { kitsu: 5 }, false), undefined)
  assert.equal(animeMeta(media(1), null, true), undefined)
  assert.equal(animeMeta(media(1, { description: 'A<br>\n<i>b</i> (Source: X)' }), { imdb: 'tt1' }, false)?.description, 'A b')
})

test('anime state: any season on air counts for the series, not for one season', () => {
  const now = new Date(2026, 0, 1, 23).getTime()
  const airingAt = new Date(2026, 0, 2, 1).getTime() / 1000
  const list = [media(1, { status: 'FINISHED' }), media(2, { status: 'RELEASING', nextAiringEpisode: { episode: 9, airingAt } })]
  const tomorrow = new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(1, 'day')
  assert.equal(animeState(list, true, now), `Ongoing · episode 9 ${tomorrow}`)
  assert.equal(animeState(list, false, now), 'Finished')
  assert.equal(animeState([list[0], media(3, { status: 'NOT_YET_RELEASED' })], true), 'More is coming')
})

test('watch order: by release, seasons of the page inside it, no title that cannot be opened', () => {
  const list = inReleaseOrder([
    media(3, { startDate: {} }),
    media(2, { startDate: { year: 2019 } }),
    media(4, { format: 'OVA', startDate: { year: 2018, month: 3 } }),
    media(1, { startDate: { year: 2016 } }),
  ])
  assert.deepEqual(
    list.map((m) => m.id),
    [1, 4, 2, 3],
  )
  const ids = [
    { imdb: 'tt1', kitsu: 11, 'thetvdb-season': 1 },
    { imdb: 'tt1', kitsu: 14, 'thetvdb-season': 0 },
    { imdb: 'tt1', kitsu: 12, 'thetvdb-season': 2 },
    null,
  ]
  const order = (kitsu: boolean, page: string) => watchOrder(list, ids, kitsu, page, 1).map((e) => [e.meta.id, e.season])
  assert.deepEqual(order(true, 'tt1'), [
    ['tt1', 1],
    ['kitsu:14', undefined],
    ['tt1', 2],
  ])
  assert.deepEqual(order(false, 'tt1'), [
    ['tt1', 1],
    ['tt1', 2],
  ])
  assert.deepEqual(order(true, 'kitsu:11'), [
    ['kitsu:11', undefined],
    ['kitsu:14', undefined],
    ['kitsu:12', undefined],
  ])
})

test('AniList: one secure link per platform, only where it can be watched', () => {
  const link = (site: string, url: string, type = 'STREAMING', isDisabled = false) => ({ site, url, type, isDisabled })
  const links = [
    link('Crunchyroll', 'http://www.crunchyroll.com/a'),
    link('YouTube', 'https://y/1'),
    link('YouTube', 'https://y/2'),
    link('Twitter', 'https://t/', 'SOCIAL'),
    link('Hulu', 'https://h/', 'STREAMING', true),
  ]
  assert.deepEqual(
    platformsOf(links).map((s) => s.externalUrl),
    ['https://www.crunchyroll.com/a', 'https://y/1'],
  )
})

test('AniList: the relations of the relations, without what is another story', () => {
  const edge = (id: number, relationType: string, more: object = {}) => ({ relationType, node: { id, type: 'ANIME', ...more } })
  const relations = {
    edges: [
      edge(2, 'SEQUEL', { relations: { edges: [edge(1, 'PREQUEL'), edge(3, 'SEQUEL')] } }),
      edge(4, 'CHARACTER', { relations: { edges: [edge(5, 'SEQUEL')] } }),
      edge(6, 'SOURCE', { type: 'MANGA' }),
      edge(7, 'SIDE_STORY', { format: 'MUSIC', relations: { edges: [edge(8, 'SEQUEL')] } }),
      edge(9, 'SIDE_STORY', { isAdult: true }),
    ],
  }
  assert.deepEqual(related({ relations }), [2, 1, 3])
  assert.deepEqual(related({}), [])
})

test('anime without its IMDb id in ARM: found by name, and only when ARM confirms it is the same title', async () => {
  const real = globalThis.fetch
  const imdb: Record<number, string> = { 1: 'tt1', 2: 'tt1', 8: 'tt8' }
  globalThis.fetch = (async (url: string, { body }: RequestInit = {}) => {
    if (url.endsWith('/imdb?id=tt1') || url.endsWith('/imdb?id=tt5')) return Response.json([])
    const sent = JSON.parse(String(body))
    if (url.endsWith('/ids'))
      return Response.json(sent.map(({ anilist: id }: { anilist: number }) => ({ anilist: id, imdb: imdb[id], 'thetvdb-season': id })))
    if (sent.variables.search) return Response.json({ data: { Page: { media: [{ id: 8 }, { id: 2 }] } } })
    const found = (sent.variables.ids as number[]).map((id) =>
      media(id, {
        genres: [],
        startDate: { year: 2000 + id },
        relations: { edges: id === 2 ? [{ relationType: 'PREQUEL', node: { id: 1, type: 'ANIME' } }] : [] },
      }),
    )
    return Response.json({ data: { Page: { media: found } } })
  }) as typeof fetch
  try {
    const info = await fetchAnimeInfo('tt1', 'tt1', 'A', false)
    assert.equal(info?.current, 1) // the first season, although only the second was found by name
    assert.deepEqual(
      info?.order.map((e) => [e.id, e.season]),
      [
        [1, 1],
        [2, 2],
      ],
    )
    assert.equal(await fetchAnimeInfo('tt5', 'tt5', 'A', false), undefined)
  } finally {
    globalThis.fetch = real
  }
})
