import assert from 'node:assert/strict'
import test from 'node:test'
import { render, SOUNDS } from './sounds'

test('sounds: no clipping, no click at the start or the end', () => {
  for (const kernels of [SOUNDS.move, SOUNDS.select, SOUNDS.back] as Parameters<typeof render>[0][]) {
    const data = render(kernels)
    assert.ok(data.every((x) => Math.abs(x) < 0.5))
    assert.ok(data[0] === 0 && Math.abs(data.at(-1) ?? 1) < 0.001)
  }
})
