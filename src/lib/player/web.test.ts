import assert from 'node:assert/strict'
import test from 'node:test'
import { convert, input } from '../../../server/media'
import { codecName, frames } from './remux'
import { parseSubtitles } from './web'

test('web: SRT and VTT subtitles', () => {
  const srt = '1\r\n00:01:02,500 --> 00:01:04,000\r\n{\\an8}Hello\r\n<i>you</i>\r\n\r\n2\r\n01:00:00,000 --> 01:00:01,000\r\nThe end\r\n'
  assert.deepEqual(parseSubtitles(srt), [
    { from: 62.5, to: 64, text: 'Hello\n<i>you</i>' },
    { from: 3600, to: 3601, text: 'The end' },
  ])
  assert.deepEqual(parseSubtitles('WEBVTT\n\n00:05.000 --> 00:06.000 line:0\nHello'), [{ from: 5, to: 6, text: 'Hello' }])
})

test('web: codec names, and splitting the converted stream', async () => {
  assert.equal(codecName({ codec: 'h264', profile: 'High', level: 41 }), 'avc1.640029')
  assert.equal(codecName({ codec: 'hevc', profile: 'Main 10', level: 153 }), 'hvc1.2.4.L153.B0')
  assert.equal(codecName({ codec: 'mpeg4', profile: 'Simple', level: 1 }), '')
  // Pieces cut anywhere: in the middle of a header, then in the middle of the data.
  const parts = [
    [0, 0, 0],
    [0, 2, 7, 8, 1, 0, 0, 0, 3, 65],
    [66, 67],
  ].map((p) => new Uint8Array(p))
  const got: number[][] = []
  const reader = { read: async () => ({ value: parts[0], done: !parts.shift() }) }
  for await (const { kind, data } of frames(reader)) got.push([kind, ...data])
  assert.deepEqual(got, [
    [0, 7, 8],
    [1, 65, 66, 67],
  ])
})

test('gateway: nothing but http, and numbers', () => {
  for (const url of ['file:///etc/passwd', '-i', 'concat:http://x']) assert.throws(() => input({ url }))
  assert.throws(() => input({ url: 'https://x', headers: { A: 'b\r\nC: d' } }))
  assert.throws(() => convert({ url: 'https://x', video: '0 -f null' as unknown as number, copy: 'h264' }))
  assert.ok(convert({ url: 'https://x', video: 0, audio: 1, copy: 'hevc' }).includes('hvc1'))
})
