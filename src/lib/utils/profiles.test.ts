import assert from 'node:assert/strict'
import test from 'node:test'
import type { Prefs } from '$lib/types'
import { freeColor, keyOf, prefsOf, splitPrefs } from './profiles'

test('profiles: the first one keeps the keys used without profiles', () => {
  assert.equal(keyOf('seen', ''), 'seen')
  assert.equal(keyOf('seen', 'a1'), 'seen@a1')
})

test('profiles: languages and screens are personal, keys and quality are not', () => {
  const prefs: Partial<Prefs> = { audio: ['fr'], screens: {}, tmdb: 'k', maxQuality: 1080 }
  assert.deepEqual(splitPrefs(prefs), { own: { audio: ['fr'], screens: {} }, device: { tmdb: 'k', maxQuality: 1080 } })
})

test('profiles: what became personal keeps the value it had on the device, and nothing else leaks', () => {
  const first: Partial<Prefs> = { card: ['year'], blurUnseen: true, autoNext: false, discord: true, audio: ['fr'], zoom: 1.2 }
  assert.deepEqual(prefsOf(first, { audio: ['ja'] }), { card: ['year'], blurUnseen: true, autoNext: false, audio: ['ja'], zoom: 1.2 })
  assert.equal(prefsOf(first, { blurUnseen: false }).blurUnseen, false)
})

test('profiles: a color each while there are some left', () => {
  const profiles = [{ id: '', name: 'A', color: freeColor([]) }]
  assert.notEqual(freeColor(profiles), profiles[0].color)
})
