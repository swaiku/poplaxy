import { clamp } from '$lib/utils/math'
import { timer } from '$lib/utils/timer'
import { player, send } from './engine.svelte'

const SEND_DELAY = 250 // a single seek when the key is released, not one per press
const BIG_JUMP = 45 // seconds from which going back is offered
const UNDO_SHOWN = 7000

/** Moves through the video: the position shown follows right away, the engine is only told once. */
export function createSeeker() {
  let target = $state<number | null>(null)
  let undo = $state<number | null>(null)
  let origin = 0
  const sending = timer()
  const forgetting = timer()

  function seekTo(to: number) {
    if (target === null) origin = player.pos
    const goal = clamp(to, 0, player.dur - 1)
    target = goal
    sending.start(() => {
      send('seek', goal)
      player.pos = goal
      undo = Math.abs(goal - origin) > BIG_JUMP ? origin : null
      target = null
      forgetting.start(() => (undo = null), UNDO_SHOWN)
    }, SEND_DELAY)
  }

  function reset() {
    sending.clear()
    forgetting.clear()
    target = null
    undo = null
  }

  return {
    /** Where the viewer is, or is going. */
    get pos() {
      return target ?? player.pos
    },
    /** Position before a big jump, for a few seconds. */
    get undo() {
      return undo
    },
    seekTo,
    reset,
  }
}
