import assert from 'node:assert/strict'
import test from 'node:test'
import type { Track } from '$lib/types'
import { audioToSelect, formatOf, groupByLanguage } from './tracks'

test('tracks: one group per language, the preferred ones then those of the file', () => {
  const track = (id: number, lang: string, external = ''): Track => ({ id, type: 'sub', lang, title: '', selected: false, external })
  const subtitle = (url: string, lang: string) => ({ url, lang })
  const groups = groupByLanguage(
    [track(1, 'spa'), track(2, 'spa'), track(3, 'eng', 'https://x/added')],
    [subtitle('a', 'ger'), subtitle('b', 'eng'), subtitle('c', 'spa'), subtitle('d', 'cze')],
    { selected: 'c', preferred: ['fre', 'eng'], codeOf: (l) => l, nameOf: (l) => l },
  )
  assert.deepEqual(
    groups.map((g) => [g.code, g.versions.map((v) => v.key), g.index]),
    [
      ['eng', ['b'], -1],
      ['spa', [1, 2, 'c'], 2],
      ['cze', ['d'], -1],
      ['ger', ['a'], -1],
    ],
  )
})

test('tracks: the preferred audio language, unless it already plays', () => {
  const audio = (id: number, lang: string, selected = false): Track => ({ id, type: 'audio', lang, title: '', selected, external: '' })
  const same = (lang: string) => lang
  const tracks = [audio(1, 'en', true), audio(2, 'fr'), audio(3, 'fr')]
  assert.equal(audioToSelect(tracks, ['ja', 'fr', 'en'], same)?.id, 2)
  assert.equal(audioToSelect(tracks, ['en', 'fr'], same), undefined)
  assert.equal(audioToSelect(tracks, ['ja'], same), undefined)
  assert.equal(audioToSelect(tracks, [], same), undefined)
})

test('tracks: formats that keep their own style', () => {
  assert.deepEqual(['ass', 'text/x-ssa', 'hdmv_pgs_subtitle', 'application/pgs', 'subrip', undefined].map(formatOf), [
    ...['ASS', 'ASS', 'Image', 'Image'],
    ...[undefined, undefined],
  ])
})

test('tracks: forced subtitles come after the full ones', () => {
  const track = (id: number, title: string): Track => ({ id, type: 'sub', lang: 'fre', title, selected: false, external: '' })
  const [group] = groupByLanguage([track(1, 'FR Forced'), track(2, 'FR'), track(3, 'FR (SDH)')], [], {
    ...{ selected: undefined, preferred: [], codeOf: (l) => l, nameOf: (l) => l },
  })
  assert.deepEqual(
    group.versions.map((v) => v.key),
    [2, 3, 1],
  )
})
