import assert from 'node:assert/strict'
import test from 'node:test'
import type { Segment } from '$lib/types'
import { fromTheIntroDB, mergeSegments, splitTimeline, withEndCredits } from './segments'

test('segments: online database, chapters win', () => {
  const online = fromTheIntroDB({ intro: [{ start_ms: 5000, end_ms: 106000 }], credits: [{ start_ms: 3250000, end_ms: null }] })
  assert.deepEqual(online, [
    { type: 'intro', start: 5, end: 106 },
    { type: 'credits', start: 3250, end: null },
  ])
  const chapters = [
    { title: 'Chapter 1', time: 0 },
    { title: 'Opening', time: 60 },
    { title: 'Part A', time: 150 },
    { title: 'Générique de fin', time: 1300 },
  ]
  assert.deepEqual(mergeSegments(chapters, online), [
    { type: 'intro', start: 60, end: 150 },
    { type: 'credits', start: 1300, end: null },
  ])
  assert.deepEqual(fromTheIntroDB(null), [])
})

test('timeline: chapters and marks', () => {
  const parts = splitTimeline(
    100,
    [
      { title: 'A', time: 0 },
      { title: 'B', time: 40 },
    ],
    [
      { type: 'intro', start: 10, end: 20 },
      { type: 'credits', start: 90, end: null },
    ],
  )
  assert.deepEqual(
    parts.map((p) => [p.from, p.to, p.type, p.title]),
    [
      [0, 10, '', 'A'],
      [10, 20, 'intro', 'A'],
      [20, 40, '', 'A'],
      [40, 90, '', 'B'],
      [90, 100, 'credits', 'B'],
    ],
  )
  assert.deepEqual(splitTimeline(100, [], [{ type: 'intro', start: 0, end: 0 }]), [{ from: 0, to: 100, type: '', title: '' }])
  assert.deepEqual(
    splitTimeline(100, [{ title: 'end', time: 99.8 }], []).map((p) => p.to),
    [100],
  )
  assert.equal(splitTimeline(0, [], []).length, 1)
})

test('timeline: the gaps between marks get a name', () => {
  const names = (segments: Segment[], body?: string) => splitTimeline(1000, [], segments, body).map((p) => p.title || p.type)
  const intro: Segment = { type: 'intro', start: 60, end: 120 }
  assert.deepEqual(names([intro, { type: 'credits', start: 900, end: 950 }], 'Episode'), ['Start', 'intro', 'Episode', 'credits', 'End'])
  assert.deepEqual(names([{ type: 'credits', start: 900, end: null }]), ['Movie', 'credits'])
  assert.deepEqual(names([]), [''])
})

test('series without a mark for the credits: the end is offered', () => {
  const intro: Segment = { type: 'intro', start: 5, end: 60 }
  assert.deepEqual(withEndCredits([intro], 1000, 30), [intro, { type: 'credits', start: 970, end: null }])
  const credits: Segment = { type: 'credits', start: 900, end: null }
  assert.deepEqual(withEndCredits([credits], 1000, 30), [credits])
  assert.deepEqual(withEndCredits([], 60, 30), [])
})
