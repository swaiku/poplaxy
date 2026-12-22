import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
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
  const values = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
  for (const [en, text] of Object.entries(fr)) assert.deepEqual(values(text), values(en))
})
