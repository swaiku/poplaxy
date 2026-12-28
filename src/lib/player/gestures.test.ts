import assert from 'node:assert/strict'
import test from 'node:test'
import { brightnessAt, pinch, sideOf } from './gestures'

test('the middle of the screen belongs to neither side', () => {
  assert.deepEqual(
    [10, 500, 990].map((x) => sideOf(x, 1000)),
    [-1, 0, 1],
  )
})

test('up is brighter, down is darker, and the screen never goes black', () => {
  assert.equal(brightnessAt(0.5, -80, 400), 0.75)
  assert.equal(brightnessAt(0.5, 80, 400), 0.25)
  assert.equal(brightnessAt(0.5, -4000, 400), 1)
  assert.ok(brightnessAt(0.5, 4000, 400) > 0)
})

test('two fingers fill the screen or give the picture back, small moves do nothing', () => {
  assert.equal(pinch(100, 150), 'fill')
  assert.equal(pinch(100, 60), 'fit')
  assert.equal(pinch(100, 105), undefined)
})
