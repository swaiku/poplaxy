import assert from 'node:assert/strict'
import test from 'node:test'
import { newerVersion } from './version'

test('version: only a higher one is new', () => {
  assert.equal(newerVersion('v0.4.0', '0.3.0'), '0.4.0')
  assert.equal(newerVersion('v0.10.0', '0.9.1'), '0.10.0')
  assert.equal(newerVersion('v1.0.0', '0.9.9'), '1.0.0')
  assert.equal(newerVersion('v0.3.0', '0.3.0'), '')
  assert.equal(newerVersion('v0.9.1', '0.10.0'), '')
})

test('version: what is not a version is ignored', () => {
  for (const tag of [undefined, null, '', '0.4.0', 'v9', 'v9.0.0-beta', 'v9.0.0 <b>']) assert.equal(newerVersion(tag, '0.3.0'), '')
})
