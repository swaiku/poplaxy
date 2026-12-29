import assert from 'node:assert/strict'
import test from 'node:test'
import { getJson, retryIn } from './http'

test('too many requests: asked once more after a short wait, never after a long one', async () => {
  const refused = (wait?: string) => new Response('', { status: 429, headers: wait ? { 'Retry-After': wait } : {} })
  assert.deepEqual([refused('2'), refused(), refused('60'), refused('Tue, 29 Dec 2026 23:00:00 GMT'), new Response('')].map(retryIn), [
    2,
    1,
    undefined,
    undefined,
    undefined,
  ])
  const real = globalThis.fetch
  let answers: Response[] = []
  globalThis.fetch = (async () => answers.shift()) as unknown as typeof fetch
  try {
    answers = [refused('0'), Response.json('ok')]
    assert.equal(await getJson('https://a'), 'ok')
    answers = [refused('0'), refused('0'), Response.json('ok')]
    await assert.rejects(getJson('https://a'))
    assert.equal(answers.length, 1)
  } finally {
    globalThis.fetch = real
  }
})
