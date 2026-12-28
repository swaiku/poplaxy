import assert from 'node:assert/strict'
import test from 'node:test'
import { loadedTo, parseSubtitles } from './web'

test('web: SRT and VTT subtitles', () => {
  const srt = '1\r\n00:01:02,500 --> 00:01:04,000\r\n{\\an8}Hello\r\n<i>you</i>\r\n\r\n2\r\n01:00:00,000 --> 01:00:01,000\r\nThe end\r\n'
  assert.deepEqual(parseSubtitles(srt), [
    { from: 62.5, to: 64, text: 'Hello\n<i>you</i>' },
    { from: 3600, to: 3601, text: 'The end' },
  ])
  assert.deepEqual(parseSubtitles('WEBVTT\n\n00:05.000 --> 00:06.000 line:0\nHello'), [{ from: 5, to: 6, text: 'Hello' }])
})

test('web: what is downloaded around the position, not what a jump left behind', () => {
  const parts = [
    [0, 40],
    [100, 130],
  ]
  const buffered = { length: 2, start: (i: number) => parts[i][0], end: (i: number) => parts[i][1] }
  assert.equal(loadedTo({ buffered, currentTime: 20 }), 40)
  assert.equal(loadedTo({ buffered, currentTime: 110 }), 130)
  assert.equal(loadedTo({ buffered, currentTime: 60 }), 0)
})
