import assert from 'node:assert/strict'
import test from 'node:test'
import type { Stream } from '$lib/types'
import { describe, isFilmed, isLink, isWebReady, pick, rank, remember, trailerId, voices, type Preferences } from './streams'

const sort = (list: Stream[], options: Partial<Preferences>) =>
  rank(list, {
    ...{ maxHeight: 2160, audio: [], subs: [], version: 'dub', criteria: ['language', 'quality', 'addon'], addons: [] },
    ...options,
  }).map((x) => x.name)

test('rank: drops what has no link, respects the screen', () => {
  const s = (name: string, url = 'https://x/' + name): Stream => ({ name, url })
  const list: Stream[] = [{ name: '1080p' }, s('4K'), s('720p'), s('1080p a'), s('1080p b'), s('x', 'file:///etc/passwd')]
  assert.deepEqual(sort(list, { maxHeight: 1080 }), ['1080p a', '1080p b', '720p', '4K'])
  assert.equal(sort(list, {})[0], '4K')
})

test('filmed in a cinema: known by its tags, not by a title', () => {
  const filmed = (title: string) => isFilmed({ title })
  for (const title of ['Film.2026.HDCAM.1080p', 'Film CAMRip', 'Film.2026.HD-TS.x264', 'Film.2026.HDTC.1080p', 'Film 2026 TELESYNC'])
    assert.equal(filmed(title), true, title)
  for (const title of ['CAM 1080p', 'Film.2026.Cam.x264', 'Film (2026) [TS] 1080p', 'My.Cam.2026.CAM.720p'])
    assert.equal(filmed(title), true, title)
  for (const title of [
    'My.Cam.2026.1080p.WEB',
    'MY CAM (2026) 1080p',
    'My Cam 1080p',
    'Film.2026.1080p.WEB.DTS-HD',
    'Film.2026.1080i.HDTV.ts',
    'Camp 2026',
  ])
    assert.equal(filmed(title), false, title)
  assert.equal(isFilmed({ name: '1080p', behaviorHints: { filename: 'Film.2026.HDCAM.mkv' } }), true)
})

test('links: only secure pages, and never what can be played here', () => {
  assert.equal(isLink({ externalUrl: 'https://www.netflix.com/title/1' }), true)
  for (const externalUrl of ['http://x/', 'stremio:///detail', 'intent://x#Intent;end', undefined])
    assert.equal(isLink({ externalUrl }), false)
  assert.equal(isLink({ url: 'https://x/a.mp4', externalUrl: 'https://x/' }), false)
})

test('rank: preferred languages', () => {
  const s = (name: string, title: string): Stream => ({ name, title, url: 'https://x/' + name })
  const list = [s('4K a', 'Film.2160p\n🇷🇺'), s('1080p a', 'Film'), s('720p a', 'Film\n🇬🇧 / 🇫🇷'), s('1080p b', 'Film.MULTi.VFF')]
  const names = (audio: string[]) => sort(list, { audio })
  assert.deepEqual(names(['fr', 'en']), ['1080p b', '720p a', '1080p a', '4K a'])
  assert.deepEqual(names(['ja']), ['4K a', '1080p a', '1080p b', '720p a'])
  const of = (title: string) => voices({ title }).audio
  assert.deepEqual(of('🇬🇧 / 🇯🇵 / 🇲🇽 / 🇺🇦 / 🇨🇿'), ['en', 'ja', 'es', 'uk', 'cs'])
  assert.deepEqual([of('The French Lesson'), of('Film VOSTFR 🇫🇷'), of('VOSTFR + FRENCH')], [[], [], ['fr']])
})

test('rank: the labels of an addon keep its order, the preferences sort inside', () => {
  const s = (name: string, title: string, addon: string): Stream => ({ name, title, addon, url: 'https://x/' })
  const list = [
    s('[A] 720p', 'Film', 'one'),
    s('[A] 1080p', 'Film FRENCH', 'one'),
    s('[B] 4K', 'Film FRENCH', 'one'),
    s('[720p] x', 'Film', 'two'),
    s('[4K] y', 'Film FRENCH', 'two'),
  ]
  assert.deepEqual(sort(list, { audio: ['fr'] }), ['[4K] y', '[A] 1080p', '[A] 720p', '[720p] x', '[B] 4K'])
  const mixed = [s('[A] 1', 'Film', 'one'), s('[B] 2', 'Film FRENCH', 'one'), s('[A] 3', 'Film', 'one'), s('[C] 4', 'Film FRENCH', 'one')]
  assert.deepEqual(sort(mixed, { audio: ['fr'] }), ['[B] 2', '[A] 1', '[A] 3', '[C] 4'])
})

test('rank: the hosting service of a source is not a group, whether it is ready is', () => {
  const s = (name: string, title: string): Stream => ({ name, title, addon: 'one', url: 'https://x/' })
  const list = [
    s('[TB⚡] 2160p', 'Show.S01E01.Title.2160p.WEB-DL.AAC2.0.H.264.DUAL-TEAM.mkv\n🌎'),
    s('[TB⬇️] 1080p', 'Show.S01E01.FRENCH.1080p.mkv'),
    s('[RD⚡] 1080p', 'Show.S01E01.Titre.MULTi.1080p.WEB.AAC.AV1-TEAM.mkv\n🌎'),
    s('[RD⚡] 720p', 'Show.S01E01.VFF.720p.mkv'),
  ]
  const sorted = ['[RD⚡] 720p', '[RD⚡] 1080p', '[TB⚡] 2160p', '[TB⬇️] 1080p']
  assert.deepEqual(sort(list, { audio: ['fr', 'en'], subs: ['fr'] }), sorted)
  assert.equal(sort(list, { audio: ['en', 'fr'] })[0], '[TB⚡] 2160p')
})

test('rank: a French MULTi goes before the original version, even when English is second', () => {
  const list = ['Show.2160p.WEB', 'Show.MULTi.1080p.WEB'].map((name) => ({ name, url: 'https://x/' }))
  assert.equal(sort(list, { audio: ['fr', 'en'] })[0], 'Show.MULTi.1080p.WEB')
})

test('rank: names that are easy to get wrong', () => {
  const first = (names: [string, string][], options: Partial<Preferences> = {}) =>
    sort(
      names.map(([name, title]) => ({ name, title, url: 'https://x/' })),
      { audio: ['fr'], subs: ['fr'], ...options },
    )[0]
  const italian: [string, string] = ['wrong', 'La nave di carta - Torno fra 2000 anni 1080p\n🇫🇷']
  assert.equal(first([italian, ['right', 'Show MULTi VFF 720p\n🇫🇷']]), 'right')
  assert.equal(
    first([
      ['wrong', 'Film UP UHD cz Fr\n🇫🇷'],
      ['right', 'Film FRENCH 1080p\n🇫🇷'],
    ]),
    'right',
  )
  assert.equal(
    first([
      ['wrong', 'show_VOST-FR-EN 1080p\n🇬🇧/🇫🇷'],
      ['right', 'Show.VFF.720p'],
    ]),
    'right',
  )
  assert.equal(
    first([
      ['wrong', 'Show 1080p'],
      ['right', 'Show.MULTi.720p'],
    ]),
    'right',
  )
  assert.equal(
    first([
      ['wrong', 'Show S01E01 VOSTFR 1080p'],
      ['right', 'Show S01E01 MULTi 1080p WEB'],
    ]),
    'right',
  )
  assert.equal(
    first([
      ['wrong', 'Show.1080p.WEB.MULTi-TEAM.mkv'],
      ['right', 'Show VOSTFR 720p'],
    ]),
    'right',
  )
  assert.equal(
    first([
      ['wrong', 'Show VOSTFR 1080p'],
      ['right', 'Show [1080p] [Multi-Audio] [Multi-Subs]'],
    ]),
    'right',
  )
  assert.equal(
    first([
      ['wrong', 'Show [Multi-Audio] [Multi-Subs] 1080p'],
      ['right', 'Show VF 480p'],
    ]),
    'right',
  )
  assert.equal(
    first([
      ['wrong', 'Show [Dual Audio] 1080p'],
      ['right', 'Show VOSTFR 1080p'],
    ]),
    'right',
  )
  assert.equal(
    first(
      [
        ['wrong', 'Show.S01Tome1.FRENCH'],
        ['right', 'Show.S01E01.FRENCH'],
      ],
      { episode: [1, 1] },
    ),
    'right',
  )
  assert.equal(
    first(
      [
        ['wrong', 'Show.FRENCH.480p'],
        ['right', 'Show.FRENCH.2160p'],
      ],
      { maxHeight: 1440 },
    ),
    'right',
  )
  assert.deepEqual(voices({ title: 'Show Eng-Jpn-Fra MSubs\n🇬🇧/🇫🇷/🇪🇸' }).audio, ['en', 'fr'])
})

test('source: summary and memory', () => {
  const s: Stream = {
    addon: 'X',
    name: 'X 4K',
    title: 'Film.2024.2160p.HDR.x265\n💾 14.2 GB',
    url: 'https://x/secret',
    behaviorHints: { bingeGroup: 'g1' },
  }
  assert.deepEqual(describe(s), { tags: ['4K', 'HDR', 'HEVC', '14.2 GB'], addon: 'X', detail: 'Film.2024.2160p.HDR.x265' })
  assert.deepEqual(describe({ url: 'https://x' }), { tags: [], addon: '', detail: '' })
  assert.ok(!JSON.stringify(remember(s)).includes('secret'))
  const best: Stream = { addon: 'Y', name: 'best' }
  assert.equal(pick([best, s], remember(s)), s)
  assert.equal(pick([best, { ...s, title: 'episode 2' }], remember(s))?.title, 'episode 2')
  assert.equal(pick([best], remember(s)), best)
  assert.equal(pick([], remember(s)), undefined)
})

test('web: sources a browser can read', () => {
  const ok = (name: string, url = 'https://x/a.mp4', behaviorHints?: Stream['behaviorHints']) => isWebReady({ name, url, behaviorHints })
  assert.ok(ok('1080p WEB-DL x264 AAC') && ok('720p', 'https://x/a.m3u8?t=1', { notWebReady: true }))
  assert.ok(!ok('1080p x265') && !ok('1080p DDP5.1') && !ok('1080p', 'https://x/a.mkv') && !ok('1080p', undefined, { notWebReady: true }))
})

test('voices: dubbed or subtitled, as addons write it', () => {
  const of = (title: string) => {
    const { audio, subs, dubbed, dual, multiSubs } = voices({ title })
    return [audio.join(' '), subs.join(' '), [dubbed && 'dub', dual && 'dual', multiSubs && 'multi'].filter(Boolean).join(' ')]
  }
  assert.deepEqual(of('Show 2160p [Dual Audio]\nDubbed / Dual Audio / 🇬🇧 / 🇫🇷'), ['en fr', '', 'dub dual'])
  assert.deepEqual(of('Show S01 (Multi-Subs)\nMulti Subs / 🇬🇧 / 🇫🇷'), ['', 'en fr', 'multi'])
  assert.deepEqual(of('x Multi.AUDIO.x265.Multi.Subs\nDubbed / Multi Audio / Multi Subs / 🇫🇷'), ['fr', 'fr', 'dub dual multi'])
  assert.deepEqual(of('Show.480p.ITASUB.JAPDUB.x264\n🇮🇹'), ['', 'it', 'dub'])
  assert.deepEqual(of('Show S1 Ger Dub (1080p)\nDubbed / 🇩🇪'), ['de', '', 'dub'])
  assert.deepEqual(of('Film.2021.BluRay Ita Eng x265\n🇬🇧 / 🇮🇹'), ['en it', '', ''])
  assert.deepEqual(of('Film.2020.VOSTFR.1080p'), ['', 'fr', ''])
  const listed = voices({ title: 'Film [AC3.ITA.FLAC.JAP.ENG.Subs.Ita.Eng.Ger.Fra.v3]\n🇯🇵/🇫🇷/🇮🇹/🇩🇪' })
  assert.deepEqual(
    [listed.audio, listed.subs],
    [
      ['ja', 'it'],
      ['it', 'en', 'de', 'fr'],
    ],
  )
  assert.deepEqual(of('Film [ac3 ITA JAP sub ITA ENG]\n🇬🇧/🇯🇵/🇮🇹'), ['ja it', 'it en', ''])
  assert.deepEqual(of('Film [AAC Sub(Chs,Jap,Fre)]\n🇯🇵/🇫🇷/🇨🇳'), ['zh', 'ja fr', ''])
  assert.deepEqual(of('Film [DTS(Jap,Fre) Sub(Chs,Jap,Fre)]\n🇯🇵/🇫🇷'), ['ja fr', 'ja fr', ''])
  assert.deepEqual(of('Film VOF SUBS.EN+FR+ES\n🇬🇧/🇫🇷/🇪🇸'), ['fr', 'en fr es', 'dub'])
  assert.deepEqual(voices({ title: 'Film Audio Fra Eng Subs Fra\n🇬🇧/🇫🇷' }).audio.includes('fr'), true)
})

test('rank: version, order of the criteria and of the addons', () => {
  const s = (name: string, title: string, addon = 'A'): Stream => ({ name, title, addon, url: 'https://x/' + name })
  const list = [
    s('4K', 'x'),
    s('1080p sub', 'VOSTFR'),
    s('720p dub', 'FRENCH', 'B'),
    s('1080p multisub', 'Multi Subs / 🇪🇸'),
    s('480p dual', 'MULTi VFF VOSTFR'),
  ]
  const mine = { audio: ['fr'], subs: ['fr'] }
  assert.deepEqual(sort(list, mine), ['720p dub', '480p dual', '1080p sub', '1080p multisub', '4K'])
  assert.deepEqual(sort(list, { ...mine, version: 'sub' }), ['1080p sub', '480p dual', '1080p multisub', '4K', '720p dub'])
  assert.deepEqual(sort(list, { ...mine, version: 'any' }), ['1080p sub', '720p dub', '480p dual', '1080p multisub', '4K'])
  assert.equal(sort(list, { ...mine, criteria: ['quality', 'language', 'addon'] })[0], '4K')
  assert.equal(sort(list, { criteria: ['addon', 'quality', 'language'], addons: ['B'] })[0], '720p dub')
})

test('trailers: known by their group or their name, never the other videos of YouTube', () => {
  const id = 'U2Qp5pL3ovA'
  const group = { behaviorHints: { bingeGroup: 'trailer' } }
  assert.equal(trailerId({ ...group, ytId: id }), id)
  assert.equal(trailerId({ name: '🎬▶️ Trailer', ytId: id }), id)
  assert.equal(trailerId({ ...group, externalUrl: `https://www.youtube.com/watch?v=${id}` }), id)
  assert.equal(trailerId({ ...group, externalUrl: `intent://www.youtube.com/watch?v=${id}#Intent;scheme=https;end` }), id)
  assert.equal(trailerId({ name: 'Free movie', ytId: id }), undefined)
  assert.equal(trailerId({ ...group, ytId: 'x"&y' }), undefined)
  assert.equal(trailerId({ ...group, externalUrl: `https://example.com/?v=${id}` }), undefined)
  assert.equal(trailerId({ name: 'Trailer Park 1080p', url: 'https://x/a.mkv' }), undefined)
})
