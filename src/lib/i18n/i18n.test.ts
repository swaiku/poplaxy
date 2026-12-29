import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { t } from '.'
import { fr } from './fr'

const root = new URL('../../', import.meta.url)
const sources = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(svelte|ts)$/.test(f) && !/i18n|\.test\./.test(f))
  .map((f) => readFileSync(new URL(f, root), 'utf8'))

test('every text of the interface has a French translation', () => {
  const texts = sources.flatMap((s) => [...s.matchAll(/\bt\(\s*(['"])(.+?)\1\s*[,)]/g)].map((m) => m[2]))
  assert.ok(texts.length > 100)
  assert.deepEqual(
    [...new Set(texts)].filter((text) => !(text in fr)),
    [],
  )
})

test('translations keep the same values', () => {
  const values = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort()
  for (const [en, text] of Object.entries(fr)) assert.deepEqual(values(text), values(en))
})

test('a count picks the form, and nothing else does', () => {
  const sources = (count: number) => t('{count} playable source|{count} playable sources', { count })
  assert.deepEqual([0, 1, 2].map(sources), ['0 playable sources', '1 playable source', '2 playable sources'])
  assert.equal(t('a|b'), 'a|b')
  assert.equal(t('constructor'), 'constructor')
})
