import assert from 'node:assert/strict'
import test from 'node:test'
import { smallest, tintOf, tintStyle } from './tint'

const picture = (...colors: [r: number, g: number, b: number, times: number][]) =>
  colors.flatMap(([r, g, b, times]) => Array.from({ length: times }, () => [r, g, b, 255]).flat())

test('the hue seen the most wins, not the average', () => {
  const { hue, strength } = tintOf(picture([200, 40, 40, 6], [40, 40, 200, 3], [128, 128, 128, 4]))!
  assert.ok(hue > 15 && hue < 40, `${hue}`)
  assert.equal(strength, 1)
})

test('a hue on both sides of 0 is not cut in two', () => {
  const { hue } = tintOf(picture([200, 60, 110, 5], [200, 60, 130, 5], [40, 160, 60, 6]))!
  assert.ok(hue > 340 || hue < 20, `${hue}`)
})

test('a grey picture leaves the app almost grey', () => {
  assert.ok(tintOf(picture([90, 90, 90, 5]))!.strength < 0.05)
})

test('nothing to see', () => {
  assert.equal(tintOf([]), undefined)
  assert.equal(tintOf([255, 0, 0, 0]), undefined)
})

test('smaller pictures', () => {
  assert.equal(smallest('https://images.metahub.space/background/medium/tt1/img'), 'https://live.metahub.space/background/small/tt1/img')
  assert.equal(smallest('https://image.tmdb.org/t/p/w1280/a.jpg'), 'https://image.tmdb.org/t/p/w300/a.jpg')
  assert.equal(smallest('https://example.org/w1280/a.jpg'), 'https://example.org/w1280/a.jpg')
})

test('a color is as light as midnight blue unless it says otherwise', () => {
  assert.equal(tintStyle({ hue: 10, strength: 1 }), '--tint-hue: 10; --tint-strength: 1; --tint-light: 1')
  assert.match(tintStyle({ hue: 0, strength: 0, light: 0 }), /--tint-light: 0$/)
})
