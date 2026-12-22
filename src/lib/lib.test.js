import test from 'node:test'
import assert from 'node:assert/strict'
import { fromTheIntroDB, mergeSegments, splitTimeline } from './segments.js'
import { mergeResults, addRecent } from './search.js'
import { rank, describe, pick, remember } from './streams.js'
import { updateProgress } from './progress.js'
import { addonBase, resourceUrl, supports } from './protocol.js'

test('rank : écarte les sources sans lien et CAM, respecte l\'écran', () => {
  const s = (name, url = 'https://x/' + name) => ({ name, url })
  const list = [{ name: '1080p' }, s('CAM 1080p'), s('4K'), s('720p'), s('1080p a'), s('1080p b'), s('x', 'file:///etc/passwd')]
  assert.deepEqual(rank(list, 1080).map((x) => x.name), ['1080p a', '1080p b', '720p', '4K', 'CAM 1080p'])
  assert.equal(rank(list, 2160)[0].name, '4K')
})

test('progression : reprise, film fini, épisode suivant', () => {
  const film = { id: 'f', type: 'movie' }
  assert.equal(updateProgress([], { meta: film, video: { id: 'f' }, pos: 50, dur: 100 })[0].pos, 50)
  assert.deepEqual(updateProgress([], { meta: film, video: { id: 'f' }, pos: 95, dur: 100 }), [])
  const videos = [{ id: 's:0:1', season: 0, episode: 1 }, { id: 's:2:1', season: 2, episode: 1, released: '2030-01-01' }, { id: 's:1:2', season: 1, episode: 2, released: '2020-01-01' }, { id: 's:1:1', season: 1, episode: 1 }]
  const serie = { id: 's', type: 'series', videos }
  const now = Date.parse('2026-01-01')
  assert.equal(updateProgress([], { meta: serie, video: { id: 's:1:1' }, pos: 99, dur: 100 }, now)[0].video.id, 's:1:2')
  assert.deepEqual(updateProgress([], { meta: serie, video: { id: 's:1:2' }, pos: 99, dur: 100 }, now), [])
})

test('protocole des extensions', () => {
  assert.equal(addonBase('stremio://a.b/cfg/manifest.json'), 'https://a.b/cfg')
  assert.throws(() => addonBase('http://a.b/manifest.json'))
  assert.throws(() => addonBase('https://a.b/'))
  assert.equal(resourceUrl('https://a.b', 'catalog', 'movie', 'top', { search: 'l\'été & co' }), "https://a.b/catalog/movie/top/search=l'%C3%A9t%C3%A9%20%26%20co.json")
  const m = { types: ['movie'], idPrefixes: ['tt'], resources: ['meta', { name: 'stream', types: ['series'], idPrefixes: ['kitsu:'] }] }
  assert.equal(supports(m, 'meta', 'movie', 'tt1'), true)
  assert.equal(supports(m, 'meta', 'movie', 'x1'), false)
  assert.equal(supports(m, 'stream', 'series', 'kitsu:1'), true)
  assert.equal(supports(m, 'stream', 'movie', 'tt1'), false)
})

test('recherche : pertinence, doublons, récentes', () => {
  const m = (id, name) => ({ id, name })
  const films = [m('1', 'Planète Dune'), m('2', 'Dune : partie 2'), m('3', 'Dune')]
  const series = [m('4', 'Dune: Prophecy'), m('3', 'Dune'), m('5', 'Été')]
  assert.deepEqual(mergeResults([films, series], 'DUNE').map((x) => x.id), ['3', '1', '4', '2', '5'])
  assert.equal(mergeResults([films, series], 'ete')[0].id, '5')
  assert.equal(mergeResults([[m('1', 'Matrix of Evil'), m('2', 'The Matrix')]], 'matrix')[0].id, '2')
  assert.deepEqual(mergeResults([], 'x'), [])
  assert.deepEqual(addRecent(['dune', 'été'], 'Ete'), ['Ete', 'dune'])
})

test('segments : base en ligne, chapitres prioritaires', () => {
  const online = fromTheIntroDB({ intro: [{ start_ms: 5000, end_ms: 106000 }], credits: [{ start_ms: 3250000, end_ms: null }] })
  assert.deepEqual(online, [{ type: 'intro', start: 5, end: 106 }, { type: 'credits', start: 3250, end: null }])
  const merged = mergeSegments([{ title: 'Chapter 1', time: 0 }, { title: 'Opening', time: 60 }, { title: 'Partie A', time: 150 }, { title: 'Générique de fin', time: 1300 }], online)
  assert.deepEqual(merged, [{ type: 'intro', start: 60, end: 150 }, { type: 'credits', start: 1300, end: null }])
  assert.deepEqual(fromTheIntroDB(null), [])
})

test('progression : le générique compte comme la fin', () => {
  const film = { id: 'f', type: 'movie' }
  assert.deepEqual(updateProgress([], { meta: film, video: { id: 'f' }, pos: 85, dur: 100, credits: 80 }), [])
  assert.equal(updateProgress([], { meta: film, video: { id: 'f' }, pos: 95, dur: 100, credits: 97 }).length, 1)
})

test('barre de lecture : chapitres et repères', () => {
  const parts = splitTimeline(100, [{ title: 'A', time: 0 }, { title: 'B', time: 40 }], [{ type: 'intro', start: 10, end: 20 }, { type: 'credits', start: 90, end: null }])
  assert.deepEqual(parts.map((p) => [p.from, p.to, p.type, p.title]), [[0, 10, '', 'A'], [10, 20, 'intro', 'A'], [20, 40, '', 'A'], [40, 90, '', 'B'], [90, 100, 'credits', 'B']])
  assert.deepEqual(splitTimeline(100, [], [{ type: 'intro', start: 0, end: 0 }]), [{ from: 0, to: 100, type: '', title: '' }])
  assert.deepEqual(splitTimeline(100, [{ title: 'fin', time: 99.8 }], []).map((p) => p.to), [100])
  assert.equal(splitTimeline(0, [], []).length, 1)
})

test('source : résumé et mémoire', () => {
  const s = { addon: 'X', name: 'X 4K', title: 'Film.2024.2160p.HDR.x265\n👤 12 💾 14.2 GB', url: 'https://x/secret', behaviorHints: { bingeGroup: 'g1' } }
  assert.deepEqual(describe(s), { tags: ['4K', 'HDR', 'HEVC', '14,2 Go'], addon: 'X', detail: 'Film.2024.2160p.HDR.x265' })
  assert.deepEqual(describe({ url: 'https://x' }), { tags: [], addon: '', detail: '' })
  assert.ok(!JSON.stringify(remember(s)).includes('secret'))
  const best = { addon: 'Y', name: 'best' }
  assert.equal(pick([best, s], remember(s)), s)
  assert.equal(pick([best, { ...s, title: 'épisode 2' }], remember(s)).title, 'épisode 2')
  assert.equal(pick([best], remember(s)), best)
  assert.equal(pick([], remember(s)), undefined)
})
