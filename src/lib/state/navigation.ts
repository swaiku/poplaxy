import { platform } from '$lib/platform'
import { tick } from 'svelte'
import type { PageName, PageProps, StackEntry } from '$lib/types'
import { sound, type SoundName } from '$lib/utils/sounds'
import { app } from './app.svelte'
import { radio } from './listening.svelte'

let running: ViewTransition | undefined
// The browser animates between the two states (see "Page transitions" in app.css).
function animate(kind: 'none' | 'forward' | 'back' | 'tab', change: () => void) {
  // No animated screenshot around the player: the video is behind the page.
  if (
    kind === 'none' ||
    !platform.pageTransitions ||
    !document.startViewTransition ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return change()
  document.documentElement.dataset.nav = kind
  const transition = document.startViewTransition(() => {
    change()
    return tick()
  })
  running = transition
  // Unless another one took over.
  transition.finished.finally(() => running === transition && delete document.documentElement.dataset.nav)
}

const isVideo = (page: PageName) => page === 'player' || page === 'cast'

export function push<P extends PageName>(page: P, props: PageProps[P]) {
  const from = app.stack.at(-1)!
  from.focus = document.activeElement
  animate(isVideo(page) ? 'none' : 'forward', () => {
    if (app.stack.at(-1) === from) app.stack.push({ page, props: { ...props } })
  })
}

// stay: opened while browsing the tabs, the selection stays in the menu (read at the last moment, it may have moved on).
export const openTab = <P extends PageName>(page: P, props: PageProps[P], stay = false) =>
  animate('tab', () => {
    app.stack = [{ page, props: { ...props }, tab: stay ? document.activeElement?.id : undefined }]
  })

// Silent during a movie, and while a radio plays.
export function chime(name: SoundName) {
  if (app.prefs.sounds && !radio.on && !['player', 'listen', 'cast'].includes(app.stack.at(-1)!.page)) sound(name)
}

const closers = new WeakMap<StackEntry, (() => boolean)[]>()
/** Going back first calls `close`, which tells whether it had something to close; the last one added goes first. Returns a function that stops it. */
export function closeFirst(close: () => boolean) {
  const page = app.stack.at(-1)!
  const list = closers.get(page) ?? []
  closers.set(page, list)
  list.push(close)
  page.onback = () => list.toReversed().some((c) => c())
  return () => void list.splice(list.indexOf(close), 1)
}

/** False when there is nothing left to go back to. */
export function back() {
  if (radio.asleep) {
    radio.asleep = false
    return true
  }
  const top = app.stack.at(-1)!
  if (app.stack.length > 1 || top.page !== 'home' || top.props.type) chime('back')
  if (top.onback?.()) return true // the page closes its own panel first
  if (app.stack.length > 1) {
    animate(isVideo(top.page) ? 'none' : 'back', () => {
      if (app.stack.length > 1) app.stack.pop()
    })
    return true
  }
  if (top.page === 'welcome' || top.page === 'profiles') return false
  if (app.stack[0].page === 'home' && !app.stack[0].props.type) return false
  openTab('home', {})
  return true
}
