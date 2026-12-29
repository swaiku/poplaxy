// Moves the selection with the arrows of a remote or a keyboard, and with the mouse.
import { clamp } from '$lib/utils/math'
import { platform, windowAction } from '$lib/platform'
import { getNextFocus } from '@bbc/tv-lrud-spatial'
import { on } from 'svelte/events'
import { back, chime } from '$lib/state/navigation'

// Its types ask for a key code, but it takes key names, which is what modern browsers give.
const nextFocus = getNextFocus as unknown as (from: Element, key: string, scope?: HTMLElement) => HTMLElement | null

const ARROWS: Record<string, [x: number, y: number]> = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }

const html = document.documentElement
const find = (root: ParentNode | null | undefined, selector: string) => root?.querySelector<HTMLElement>(selector)
const focused = () => document.activeElement as HTMLElement | null
const scope = () =>
  find(document, '#app > main:not([inert]) [data-modal]:not([inert])') ?? find(document, '#app > main:not([inert])') ?? undefined

/** The last input was the mouse, not the remote. */
export const usingMouse = () => html.classList.contains('mouse')

export function focus(el?: HTMLElement | null, instant = false) {
  if (!el) return
  el.focus({ preventScroll: true })
  const shelf = slide(el, instant)
  const section = el.closest<HTMLElement>('[data-snap]')
  ;(section ?? shelf ?? el).scrollIntoView({
    block: (section?.dataset.snap as ScrollLogicalPosition | undefined) ?? 'center',
    inline: 'center',
    behavior: instant ? 'instant' : 'smooth',
  })
}

// Scrolls the row to the element: centered, or just enough to show it entirely with a bit of its neighbours on both sides.
// One card is opening while its neighbour closes: this works on the final widths (.card in app.css).
export function slide(el: HTMLElement, instant = false, nearest = false) {
  const shelf = el.closest<HTMLElement>('.shelf')
  if (!shelf) return
  const item = [...shelf.children].find((child) => child.contains(el)) as HTMLElement
  const card = item.matches('.card')
  const h = item.offsetHeight
  const css = getComputedStyle(shelf)
  const width = card ? (h * 16) / 9 : item.offsetWidth
  const left = card
    ? parseFloat(css.paddingLeft) + [...shelf.children].indexOf(item) * ((h * 2) / 3 + parseFloat(css.columnGap))
    : item.offsetLeft
  const room = shelf.clientWidth - width
  const peek = parseFloat(css.paddingLeft)
  const target = nearest ? clamp(shelf.scrollLeft, left - room + peek, left - peek) : left - room / 2
  glide(shelf, clamp(target, 0, shelf.scrollWidth - shelf.clientWidth), instant)
  return shelf
}

// Damped spring: each press moves the target without breaking the momentum, while the browser's own scrolling starts over.
const STIFF = 13 // gets there in about 0.4 s
const LONGEST_FRAME = 34 // ms: a slower frame does not make the spring jump
const CLOSE = 0.5 // px
const SLOW = 10 // px per second
const glides = new WeakMap<HTMLElement, { x: number; speed: number; target: number; last: number; frame: number }>()
function glide(shelf: HTMLElement, target: number, instant: boolean) {
  const running = glides.get(shelf)
  if (instant) {
    if (running) cancelAnimationFrame(running.frame)
    glides.delete(shelf)
    shelf.scrollLeft = target
    return
  }
  if (running) {
    running.target = target
    return
  }
  const g = { x: shelf.scrollLeft, speed: 0, target, last: performance.now(), frame: 0 }
  glides.set(shelf, g)
  const step = (now: number) => {
    // The wheel or a finger took over; there is none on the TV, and this read costs a layout.
    if (platform.pointer && Math.abs(shelf.scrollLeft - g.x) > 2) {
      glides.delete(shelf)
      return
    }
    const dt = clamp(now - g.last, 0, LONGEST_FRAME) / 1000
    g.last = now
    g.speed += (STIFF * STIFF * (g.target - g.x) - 2 * STIFF * g.speed) * dt
    g.x += g.speed * dt
    const done = Math.abs(g.target - g.x) < CLOSE && Math.abs(g.speed) < SLOW
    shelf.scrollLeft = done ? g.target : g.x
    if (done) glides.delete(shelf)
    else g.frame = requestAnimationFrame(step)
  }
  g.frame = requestAnimationFrame(step)
}

const STILL_THERE = 0.75 // share of the first screen in view

// Tells when the first screen of a page has been left. A scroll listener would force a layout on every frame.
export const leaving = (change: (left: boolean) => void) => (node: HTMLElement) => {
  // On its side, a phone is lower than the first screen, which is then never entirely in view.
  const left = (e: IntersectionObserverEntry) =>
    e.intersectionRect.height < STILL_THERE * Math.min(e.boundingClientRect.height, e.rootBounds?.height ?? Infinity)
  const io = new IntersectionObserver((entries) => change(left(entries.at(-1)!)), {
    root: node.parentElement,
    threshold: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, STILL_THERE],
  })
  io.observe(node)
  return () => io.disconnect()
}

// Between cards the next one is known: measuring the whole page on every press would drop frames on the TV.
function neighbour(el: HTMLElement, key: string) {
  if (!el.matches('.card')) return
  if (key === 'ArrowLeft') return el.previousElementSibling as HTMLElement | null
  if (key === 'ArrowRight') return el.nextElementSibling as HTMLElement | null
  const section = el.closest('[data-snap="start"]')
  const next = key === 'ArrowDown' ? section?.nextElementSibling : section?.previousElementSibling
  if (!next?.matches('[data-snap="start"]')) return
  const x = el.getBoundingClientRect().left
  // Left edges are compared: from the start of a row, we land on the start of the other.
  return [...next.querySelectorAll<HTMLElement>('.card')]
    .map((card) => ({ card, gap: Math.abs(card.getBoundingClientRect().left - x) }))
    .sort((a, b) => a.gap - b.gap)[0]?.card
}

// First focus of a page: the element marked data-first, otherwise the first one available, never the back button (.chrome).
// A finger needs none, and the keyboard would open over the search page.
export function focusFirst(root = scope()) {
  if (platform.touch && usingMouse()) return
  // A dialog that fades out is still there, but cannot take the focus.
  focus(find(root, '[data-first]:not([inert] *)') ?? find(root, 'button:not([tabindex="-1"], .chrome), input'), true)
}

// The page was opened before its content arrived: the focus joins it once loaded.
export function focusIfLost() {
  if (!scope()?.contains(document.activeElement)) focusFirst()
}

// Tells while an element is in use: focused with the remote, or under the mouse, whose focus stays on the last thing it hovered.
export const inUse = (change: (used: boolean) => void) => (node: HTMLElement) => {
  const stops = [
    on(node, 'focusin', () => !usingMouse() && change(true)),
    on(node, 'focusout', () => change(false)),
    on(node, 'pointerenter', (e) => change(e.pointerType === 'mouse')),
    on(node, 'pointerleave', () => change(false)),
  ]
  return () => stops.forEach((stop) => stop())
}

/** A letter of a physical keyboard, not a shortcut nor OK. */
export const isTyping = (e: KeyboardEvent) => e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey

/** Calls `load` when the element is less than a screen away. */
export const whenNear = (load: () => void) => (node: HTMLElement) => {
  const io = new IntersectionObserver(([e]) => e.isIntersecting && load(), { root: node.closest('.scroller'), rootMargin: '100%' })
  io.observe(node)
  return () => io.disconnect()
}

// On the TV, moving onto a field must not open the on-screen keyboard: only OK does. A read-only field never opens it.
export function keyboardOnDemand(input: HTMLInputElement) {
  if (platform.pointer) return
  const lock = () => (input.readOnly = true)
  const open = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || !input.readOnly) return
    e.preventDefault()
    input.blur()
    input.readOnly = false
    input.focus({ preventScroll: true })
  }
  lock()
  const stops = [on(input, 'blur', lock), on(input, 'keydown', open)]
  return () => stops.forEach((stop) => stop())
}

// A real mouse movement, not a page scrolling under a pointer that stays still.
// movementX is not enough: WebKitGTK leaves it at 0.
export function mouseTracker() {
  let x: number | undefined
  let y: number | undefined
  return (e: PointerEvent) => {
    const moved = x !== undefined && (x !== e.screenX || y !== e.screenY)
    x = e.screenX
    y = e.screenY
    return moved && e.pointerType === 'mouse'
  }
}

const BOUNCE = 220 // ms
const FAST = 300 // ms between two presses: the browser starts its scrolling over at each one, and would never catch up
let pressed = -FAST // time of the last arrow

function move(e: KeyboardEvent) {
  const fast = e.repeat || e.timeStamp - pressed < FAST
  pressed = e.timeStamp
  const root = scope()
  const from = focused()
  if (!from || !root?.contains(from)) {
    focusFirst(root)
    // Empty or failed page: there is always the back button.
    if (!root?.contains(document.activeElement)) focus(find(root, '.chrome'))
    return
  }
  const quick = fast && (e.key === 'ArrowUp' || e.key === 'ArrowDown')
  const beside = neighbour(from, e.key)
  if (beside) return focus(beside, quick)
  // Rows that go together (seasons, then episodes): the current item may not be above or below this one.
  const row = ARROWS[e.key][1] ? from.closest('.shelf')?.closest('section') : null
  const linked = find(e.key === 'ArrowDown' ? row?.nextElementSibling : row?.previousElementSibling, '.shelf [data-entry]')
  if (row?.querySelector('[data-entry]') && linked) return focus(linked, quick)
  // The content of the page first: the row above, off screen, is further away than the tab bar.
  const rows = from.closest<HTMLElement>('.vt-rows, .vt-content')
  // Side menu: entered from its right, left the same way.
  const side = html.classList.contains('side')
  const rail = side && rows ? find(root, '.vt-nav') : null
  const outside = rail ? (e.key === 'ArrowLeft' ? rail : null) : nextFocus(from, e.key, root)
  // The top menu is reached by going up, never sideways.
  const sideways = rows && !side && ARROWS[e.key][0] && outside?.closest('.vt-nav')
  const elsewhere = sideways ? null : outside
  // Up and down stay in the settings while they can: the list of sections beside them may be closer than the next line.
  const lines = ARROWS[e.key][1] ? from.closest<HTMLElement>('.vt-content nav + section') : null
  const next: HTMLElement | null = (lines && nextFocus(from, e.key, lines)) || (rows && nextFocus(from, e.key, rows)) || elsewhere
  // From the menu, go to the first button (or the open settings section) rather than to whatever is below.
  const docked = html.classList.contains('docked')
  const leavesMenu = !docked && e.key === (side ? 'ArrowRight' : 'ArrowDown') && from.closest('.vt-nav')
  const first = leavesMenu && find(root, '.vt-rows [data-snap] button, .vt-content nav [aria-current]')
  if (first) return focus(first)
  // From the sections of the settings, start at the top rather than at the same height.
  const sections = from.closest('.vt-content nav')
  if (sections && next && sections.nextElementSibling?.contains(next)) {
    find(sections.nextElementSibling, ':is(button:not([tabindex="-1"]), input, [tabindex="0"]):not([inert] *)')?.focus({
      preventScroll: true,
    })
    return rows?.scrollTo({ top: 0, behavior: 'smooth' })
  }
  // Row linked to the featured titles: entered through the movie shown above it.
  const enters = !e.repeat && next?.matches('.card') && !from.matches('.card')
  const shown = enters && find(next?.parentElement, '.card.open')
  if (shown) return focus(shown)
  // Row with a current item: entered through it, wherever we come from.
  const shelf = next?.closest<HTMLElement>('.shelf')
  const entry = ARROWS[e.key][1] && !shelf?.contains(from) && find(shelf, '[data-entry]')
  if (entry) return focus(entry, quick)
  if (next) {
    // The menu is entered through the open tab, otherwise going up would change page.
    const menu = next.closest('nav')
    return focus((menu && menu !== from.closest('nav') && find(menu, '[aria-current]')) || next, quick)
  }
  // The menu of a phone is at the other end of the page: going up from the top reaches it too.
  const menu = docked && e.key === 'ArrowUp' && !from.closest('.vt-nav') && find(root, '.vt-nav [aria-current]')
  if (menu) return focus(menu)
  // End of the list: a small bounce in the requested direction.
  const [x, y] = ARROWS[e.key]
  if (!e.repeat) from.animate({ translate: ['0 0', `${x}px ${y}px`, '0 0'] }, { duration: BOUNCE, easing: 'ease-out' })
}

export function startRemote() {
  const moved = mouseTracker()
  const using = (mouse: boolean) => html.classList.toggle('mouse', mouse) // the focus is quieter with a mouse
  // A sound when the selection really moved, not on mouse hover nor at the end of a list.
  on(
    window,
    'keydown',
    (e) => {
      const from = document.activeElement
      if (e.key in ARROWS)
        setTimeout(() => {
          if (document.activeElement !== from) chime('move')
        })
    },
    { capture: true },
  )
  on(window, 'click', (e) => {
    if ((e.target as Element).closest('button:not(.chrome), a')) chime('select') // .chrome: going back has its own sound
  })
  on(window, 'keydown', (e) => {
    const input = e.target instanceof HTMLInputElement ? e.target : null
    if (!platform.touch || !input) using(false) // typing on a phone does not mean there is a keyboard to move with
    if (e.key === 'Escape' || (e.key === 'Backspace' && !input)) {
      e.preventDefault()
      back()
      return
    }
    if (e.key === 'F11') return windowAction('fullscreen')
    // OK held down: a single click, otherwise the next page gets it too.
    if (e.key === 'Enter' && e.repeat) return e.preventDefault()
    if (!(e.key in ARROWS)) return
    if (input) {
      if (e.key === 'ArrowLeft' && (input.selectionStart ?? 0) > 0) return
      if (e.key === 'ArrowRight' && (input.selectionEnd ?? 0) < input.value.length) return
    }
    e.preventDefault()
    move(e)
  })
  on(window, 'pointerdown', (e) => e.pointerType === 'touch' && using(true))
  // With a mouse, hovering is selecting.
  on(window, 'pointermove', (e) => {
    if (!moved(e)) return
    using(true)
    const el = (e.target as Element).closest?.<HTMLElement>('button:not([tabindex="-1"])')
    if (el && el !== document.activeElement && !(document.activeElement instanceof HTMLInputElement)) {
      el.focus({ preventScroll: true })
      if (el.matches('.card')) slide(el, false, true)
    }
  })
  // Fast scrolling: the row was too short to reach the card during the animations, adjust once it is open.
  on(window, 'transitionend', (e) => {
    const el = e.target as HTMLElement
    if (e.propertyName === 'width' && !e.pseudoElement && el === document.activeElement && el.matches('.card'))
      slide(el, false, usingMouse())
  })
  // "Back" button of the mouse.
  on(window, 'mouseup', (e) => {
    if (e.button === 3) back()
  })
  window.back = back
}
