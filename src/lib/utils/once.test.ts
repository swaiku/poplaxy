import assert from 'node:assert/strict'
import test from 'node:test'
import { once } from './once'

test('asked once by name, and again after a failure', async () => {
  const kept = once<number>()
  let asked = 0
  const ask = async () => ++asked
  assert.deepEqual(await Promise.all([kept('a', ask), kept('a', ask), kept('b', ask)]), [1, 1, 2])
  await assert.rejects(kept('c', () => Promise.reject(new Error('down'))))
  assert.equal(await kept('c', ask), 3)
})
