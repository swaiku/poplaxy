import assert from 'node:assert/strict'
import test from 'node:test'
import { shortDate, timeLeft } from './format'

test('dates only give their year when it is not this one', () => {
  const now = new Date(2026, 5, 1).getTime()
  assert.ok(!shortDate('2026-03-26T12:00:00Z', now).includes('2026'))
  assert.ok(shortDate('2025-03-26T12:00:00Z', now).includes('2025'))
  assert.deepEqual([shortDate(undefined, now), shortDate('?', now)], ['', ''])
})

test('time left is rounded up', () => assert.ok(timeLeft({ pos: 0, dur: 61 }).includes('2 min')))
