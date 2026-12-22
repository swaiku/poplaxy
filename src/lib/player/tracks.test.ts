import assert from 'node:assert/strict'
import test from 'node:test'
import type { Track } from '$lib/types'
import { groupByLanguage } from './tracks'

test('tracks: one group per language, those of the file first', () => {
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
      ['spa', [1, 2, 'c'], 2],
      ['eng', ['b'], -1],
      ['cze', ['d'], -1],
      ['ger', ['a'], -1],
    ],
  )
})
