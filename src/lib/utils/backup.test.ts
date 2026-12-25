import assert from 'node:assert/strict'
import test from 'node:test'
import { backupFile, collect, readBackup, replace, type Saved } from './backup'

/** `room`: how many keys fit. */
function storage(start: Saved, room = Infinity) {
  const map = new Map(Object.entries(start))
  return {
    ...{
      getItem: (k: string) => map.get(k) ?? null,
      removeItem: (k: string) => void map.delete(k),
      key: (i: number) => [...map.keys()][i],
    },
    setItem(k: string, v: string) {
      if (!map.has(k) && map.size >= room) throw new Error('full')
      map.set(k, v)
    },
    get length() {
      return map.size
    },
    all: () => Object.fromEntries(map),
  }
}

const saved: Saved = {
  ...{
    addons: '[{"base":"https://a.example"},{"base":"./libre"}]',
    prefs: '{"tmdb":"k"}',
    profiles: '[{"id":"","name":"A"}]',
    profile: '""',
  },
  ...{ progress: '[]', 'seen@ab12': '["tt1"]', 'prefs@ab12': '{}', welcome: '"done"' },
}

test('backup: everything comes back on another device, what it had goes away', () => {
  const there = storage({ addons: '[]', 'liked@old': '[]', other: 'kept' })
  replace(there, readBackup(backupFile(collect(storage({ ...saved, other: 'x' }))))!)
  assert.deepEqual(there.all(), { ...saved, other: 'kept' })
})

test('backup: a file that is not one, or was tampered with, is refused', () => {
  const bad: Saved[] = [
    { addons: '[{"base":"http://a.example"}]' },
    { addons: '[{"base":"javascript:alert(1)"}]' },
    { addons: '{}' },
    { addons: 'oops' },
    { ...saved, unknown: '1' },
    { ...saved, 'seen@../x': '[]' },
    { ...saved, prefs: '[]' },
    { ...saved, profiles: '[]' },
    { ...saved, profiles: '[{"id":"@x","name":"A"}]' },
    { prefs: '{}' },
  ]
  for (const one of bad) assert.equal(readBackup(backupFile(one)), undefined, JSON.stringify(one))
  for (const text of ['', 'null', '{}', '[]', JSON.stringify({ app: 'other', format: 1, saved })]) assert.equal(readBackup(text), undefined)
  assert.deepEqual(readBackup(backupFile(saved)), saved)
})

test('backup: when it does not fit, nothing is lost', () => {
  const before = { addons: '[]', prefs: '{"zoom":1}' }
  const full = storage(before, 3)
  assert.throws(() => replace(full, saved))
  assert.deepEqual(full.all(), before)
})
