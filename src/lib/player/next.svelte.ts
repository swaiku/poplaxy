import { untrack } from 'svelte'
import { app } from '$lib/state/app.svelte'
import { player } from './engine.svelte'

interface Options {
  hasNext: () => boolean
  /** Start of the credits, when it is known. */
  credits: () => number | undefined
  pos: () => number
  onnext: () => void
}

/**
 * The next episode is offered from the credits, or in the last seconds when they are unknown. The time chosen in the
 * settings then counts down, over again after a jump.
 */
export function offerNext({ hasNext, credits, pos, onnext }: Options) {
  let declined = $state(false)
  let countFrom = $state<number | null>(null)
  const from = $derived(credits() ?? player.dur - Math.min(app.prefs.nextWait, player.dur / 4))
  const active = $derived(hasNext() && player.dur > 0 && pos() >= from)
  const left = $derived(countFrom === null ? null : Math.max(0, Math.ceil(Math.min(countFrom + app.prefs.nextWait, player.dur) - pos())))

  $effect(() => {
    countFrom = active ? untrack(pos) : null
  })
  $effect(() => {
    if (left !== 0 || declined || player.ended) return
    if (app.prefs.autoNext) untrack(onnext)
    else declined = true
  })

  return {
    get active() {
      return active
    },
    /** Seconds before it starts, nothing while it is not offered. */
    get left() {
      return left
    },
    get declined() {
      return declined
    },
    decline() {
      declined = true
    },
    restart(at: number) {
      if (countFrom !== null) countFrom = at
    },
    reset() {
      declined = false
    },
  }
}
