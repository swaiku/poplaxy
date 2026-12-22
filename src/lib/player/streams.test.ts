import assert from 'node:assert/strict'
import test from 'node:test'
import type { Stream } from '$lib/types'
import { describe, isWebReady, languages, pick, rank, remember } from './streams'

test('rank: drops what has no link, puts CAM last, respects the screen', () => {
  const s = (name: string, url = 'https://x/' + name): Stream => ({ name, url })
  const list: Stream[] = [
    { name: '1080p' },
    s('CAM 1080p'),
    s('4K'),
    s('720p'),
    s('1080p a'),
    s('1080p b'),
    s('x', 'file:///etc/passwd'),
  ]
  assert.deepEqual(
    rank(list, 1080).map((x) => x.name),
    ['1080p a', '1080p b', '720p', '4K', 'CAM 1080p'],
  )
  assert.equal(rank(list, 2160)[0].name, '4K')
})

test('rank: preferred languages', () => {
  const s = (name: string, title: string): Stream => ({ name, title, url: 'https://x/' + name })
  const list = [
    s('4K a', 'Film.2160p\n🇷🇺'),
    s('1080p a', 'Film'),
    s('CAM', 'Film\n🇫🇷'),
    s('720p a', 'Film\n🇬🇧 / 🇫🇷'),
    s('1080p b', 'Film.MULTi.VFF'),
  ]
  const names = (preferred: string[]) => rank(list, 2160, preferred).map((x) => x.name)
  assert.deepEqual(names(['fr', 'en']), ['1080p b', '720p a', '1080p a', '4K a', 'CAM'])
  assert.deepEqual(names(['ja']), ['4K a', '1080p a', '1080p b', '720p a', 'CAM'])
  const of = (title: string) => languages({ title })
  assert.deepEqual(of('🇬🇧 / 🇯🇵 / 🇲🇽 / 🇺🇦 / 🇨🇿'), ['en', 'ja', 'es', 'uk', 'cs'])
  assert.deepEqual([of('The French Lesson'), of('Film VOSTFR 🇫🇷'), of('VOSTFR + FRENCH')], [['en'], ['en'], ['fr']])
})

test('source: summary and memory', () => {
  const s: Stream = {
    addon: 'X',
    name: 'X 4K',
    title: 'Film.2024.2160p.HDR.x265\n👤 12 💾 14.2 GB',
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
