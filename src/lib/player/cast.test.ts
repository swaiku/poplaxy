import assert from 'node:assert/strict'
import test from 'node:test'
import { relay } from './cast'
import { DEFAULT_STYLE } from './subtitles'

function sent(command: string, value: unknown) {
  const calls: unknown[] = []
  relay(command, value, (...call) => calls.push(call))
  return calls[0]
}
const movie = { url: 'https://a.example/movie.mkv', title: 'Sintel', start: 12.5, volume: 40, headers: { Referer: 'https://a.example' } }

test('cast: what the player of the phone sends goes through', () => {
  assert.deepEqual(sent('load', movie), ['load', { ...movie, volume: 100 }])
  const others = [
    ['pause', false],
    ['seek', 0],
    ['audio', '1:0'],
    ['sub', null],
    ['sub', '2:3'],
    ['addsub', { url: 'http://a.example/fr.srt', lang: 'fr' }],
    ['aspect', '2.39:1'],
    ['substyle', DEFAULT_STYLE],
  ] as const
  for (const [command, value] of others) assert.deepEqual(sent(command, value), [command, value])
})

test('cast: only plays from the web', () => {
  for (const url of [
    'file:///etc/passwd',
    'content://a/b',
    'javascript:alert(1)',
    '',
    undefined,
    { toString: () => 'https://a.example' },
  ]) {
    assert.equal(sent('load', { ...movie, url }), undefined)
    assert.equal(sent('addsub', { url, lang: 'fr' }), undefined)
  }
})

test('cast: what would crash the player is dropped', () => {
  const hostile = [
    ['load', null],
    ['load', { ...movie, start: 'soon' }],
    ['load', { ...movie, start: -1 }],
    ['pause', 'yes'],
    ['seek', null],
    ['seek', NaN],
    ['audio', '1'],
    ['audio', null],
    ['sub', 'a:b'],
    ['aspect', '1:0'],
    ['substyle', null],
    ['substyle', { ...DEFAULT_STYLE, color: 'red' }],
    ['substyle', { ...DEFAULT_STYLE, size: 1e9 }],
  ] as const
  for (const [command, value] of hostile) assert.equal(sent(command, value), undefined, `${command} ${JSON.stringify(value)}`)
})

test('cast: no other command exists', () => {
  for (const command of ['stop', 'volume', 'hwdec', 'lift', 'toString', '__proto__']) assert.equal(sent(command, null), undefined)
})

test('cast: only text is left of the headers and the title', () => {
  const [, value] = sent('load', { ...movie, headers: { A: 'b', C: { d: 1 } }, title: 'x'.repeat(500), other: 1 }) as [string, typeof movie]
  assert.deepEqual(value.headers, { A: 'b' })
  assert.equal(value.title.length, 200)
  assert.equal('other' in value, false)
})
