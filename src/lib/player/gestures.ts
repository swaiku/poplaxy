// What fingers do on the video: up and down on the left for the brightness, two fingers for the size of the picture.
import { on } from 'svelte/events'
import { clamp } from '$lib/utils/math'

const SIDE = 0.35 // share of the width, on each side
const TRAVEL = 0.8 // share of the height, from the darkest to the brightest
const DARKEST = 0.05 // never a black screen
const SPREAD = 1.15 // how much the distance between the fingers has to change
const SLOP = 12 // px before a press becomes a move

/** -1 on the left of the screen, 1 on the right, 0 in the middle. */
export const sideOf = (x: number, width: number) => (x < width * SIDE ? -1 : x > width * (1 - SIDE) ? 1 : 0)

/** Brightness (0 to 1) once the finger has moved down by `dy`. */
export const brightnessAt = (from: number, dy: number, height: number) => clamp(from - dy / (height * TRAVEL), DARKEST, 1)

/** Two fingers moving apart fill the screen, closer they give the whole picture back. */
export const pinch = (before: number, now: number) => (now > before * SPREAD ? 'fill' : now < before / SPREAD ? 'fit' : undefined)

interface Point {
  x: number
  y: number
}

interface Handlers {
  brightness: () => number
  onbrightness: (value: number) => void
  onpinch: (aspect: 'fill' | 'fit') => void
}

export const gestures =
  ({ brightness, onbrightness, onpinch }: Handlers) =>
  (node: HTMLElement) => {
    const fingers = new Map<number, Point>()
    let start: (Point & { level?: number }) | undefined // finger that may set the brightness
    let apart = 0 // px between the two fingers at first, 0 once they did something
    const distance = () => {
      const [a, b] = [...fingers.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    const lift = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      start = undefined
      apart = 0
    }
    const stops = [
      on(node, 'pointerdown', (e) => {
        if (e.pointerType !== 'touch') return
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        start = fingers.size === 1 && sideOf(e.clientX, innerWidth) < 0 ? { x: e.clientX, y: e.clientY } : undefined
        apart = fingers.size === 2 ? distance() : 0
      }),
      on(node, 'pointermove', (e) => {
        if (!fingers.has(e.pointerId)) return
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (apart) {
          const aspect = pinch(apart, distance())
          if (!aspect) return
          apart = 0
          return onpinch(aspect)
        }
        if (!start) return
        const dy = e.clientY - start.y
        if (start.level === undefined) {
          const dx = Math.abs(e.clientX - start.x)
          if (Math.max(dx, Math.abs(dy)) < SLOP) return
          if (dx > Math.abs(dy)) return void (start = undefined)
          start.level = brightness()
        }
        onbrightness(brightnessAt(start.level, dy, innerHeight))
      }),
      on(node, 'pointerup', lift),
      on(node, 'pointercancel', lift),
    ]
    return () => stops.forEach((stop) => stop())
  }
