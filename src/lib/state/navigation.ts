import { tick } from 'svelte'
import type { PageName, PageProps } from '$lib/types'
import { sound, type SoundName } from '$lib/utils/sounds'
import { app } from './app.svelte'

// The browser animates between the two states (see "Page transitions" in app.css).
function animate(kind: 'none' | 'forward' | 'back' | 'tab', change: () => void) {
  // No animated screenshot around the player: the video is behind the page.
  // None on the TV either, its chip needs half a second to capture two pages.
  if (kind === 'none' || window.android || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return change()
  document.documentElement.dataset.nav = kind
  document.startViewTransition(() => {
    change()
    return tick()
  })
}

export function push<P extends PageName>(page: P, props: PageProps[P]) {
  const from = app.stack.at(-1)!
  from.focus = document.activeElement
  animate(page === 'player' ? 'none' : 'forward', () => {
    if (app.stack.at(-1) === from) app.stack.push({ page, props: { ...props } })
  })
}

// stay: opened while browsing the tabs, the selection stays in the menu (read at the last moment, it may have moved on).
export const openTab = <P extends PageName>(page: P, props: PageProps[P], stay = false) =>
  animate('tab', () => {
    app.stack = [{ page, props: { ...props }, tab: stay ? document.activeElement?.id : undefined }]
  })

// Silent during a movie.
export function chime(name: SoundName) {
  if (app.prefs.sounds && app.stack.at(-1)?.page !== 'player') sound(name)
}

/** False when there is nothing left to go back to. */
export function back() {
  const top = app.stack.at(-1)!
  if (app.stack.length > 1 || top.page !== 'home' || top.props.type) chime('back')
  if (top.onback?.()) return true // the page closes its own panel first
  if (app.stack.length > 1) {
    animate(top.page === 'player' ? 'none' : 'back', () => {
      if (app.stack.length > 1) app.stack.pop()
    })
    return true
  }
  if (app.stack[0].page === 'home' && !app.stack[0].props.type) return false
  openTab('home', {})
  return true
}

// In the YouTube app on the TV, in the browser elsewhere.
export function openTrailer(id: string) {
  const native = window.android ?? window.linux
  if (native) native.trailer(id)
  else window.open(`https://www.youtube.com/watch?v=${id}`, '_blank', 'noopener')
}
