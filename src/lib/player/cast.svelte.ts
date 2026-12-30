// Phone side of playing on a TV. The page stays the one of the phone, with its progress and its next episodes:
// only the engine is elsewhere, behind the same contract (see docs/player-contract.md).
import { t } from '$lib/i18n'
import { cast as sendCast, castSources, castTo, findTvs } from '$lib/platform'
import { toast } from '$lib/state/app.svelte'
import type { PlayerState } from '$lib/types'
import { getJson } from '$lib/utils/http'
import { isCastable, type CastAnswer } from './cast'
import { player, sendTo } from './engine.svelte'

const LOST = 6 // answers in a row that are missing, at least 1 s apart, before giving up

export interface Tv {
  name: string
  address: string
}

let tvs = $state.raw<Tv[]>([])
let tv = $state.raw<Tv>()
let step = $state<'' | 'connecting' | 'asking' | 'refused' | 'busy' | 'silent' | 'on'>('')
let over = $state(false)
let used = false // the player of this phone sends its commands to the TV
let started = false // and the TV did play its video
let missed = 0
let screen = 0 // px
let onready: (() => void) | undefined

window.__tvs = (found) => (tvs = found)
window.__cast = (answer) => {
  if (!tv) return
  if (step === 'on') follow(answer)
  else if (!answer) giveUp('silent')
  else if (answer.status === 'refused' || answer.status === 'busy') giveUp(answer.status)
  else if (answer.status === 'asking') step = 'asking'
  else {
    step = 'on'
    missed = 0
    screen = Number(answer.screen) || 0
    onready?.()
  }
}

function follow(answer: CastAnswer | null) {
  if (answer?.status === 'playing' && used) {
    started = true
    missed = 0
    // The lists come back at each answer: only a change must wake up what follows them.
    const news = Object.entries(answer.state ?? {}).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(player[key as keyof PlayerState]),
    )
    Object.assign(player, Object.fromEntries(news))
  } else if (answer?.status === 'ready' && !used) missed = 0
  else if (answer?.status === 'ready' && started) {
    started = false
    over = true // closed on the TV, which can still play the next one
  } else if (++missed >= LOST) {
    over = used
    giveUp('')
    toast(t('The TV does not answer.'))
  }
}

function giveUp(reason: typeof step) {
  sendTo()
  castTo('')
  tv = undefined
  step = reason
}

let asked = 0
const waiting = new Map<number, (answer: unknown) => void>()
window.__sources = (id, answer) => {
  waiting.get(id)?.(answer)
  waiting.delete(id)
}

/** Sources of an addon, asked by the TV when it is the one to play them: some only work from the address that asked. */
export async function askSources<T>(url: string): Promise<T> {
  if (step !== 'on' || !url.startsWith('https://')) return getJson<T>(url)
  const answer = await new Promise<unknown>((done) => {
    waiting.set(++asked, done)
    castSources(asked, url)
  })
  return (answer as T | null) ?? getJson<T>(url)
}

export const cast = {
  /** Height of the picture of the TV, 0 without one. */
  get screen() {
    return step === 'on' ? screen : 0
  },
  get tvs() {
    return tvs
  },
  get name() {
    return tv?.name ?? ''
  },
  get step() {
    return step
  },
  /** Connected: the videos play there. */
  get on() {
    return step === 'on'
  },
  /** The TV stopped the video by itself. */
  get over() {
    return over
  },
  search(on: boolean) {
    if (on) tvs = []
    if (on && !tv) step = '' // how the last try went
    findTvs(on)
  },
  connect(to: Tv, ready?: () => void) {
    this.leave()
    giveUp('connecting')
    tv = to
    onready = ready
    castTo(to.address)
  },
  /** The player opens a video on the TV. */
  use() {
    used = true
    started = over = false
    missed = 0
    sendTo((command, value) => isCastable(command) && sendCast(command, value))
  },
  /** The player closes, or plays here again. The TV stays connected. */
  leave() {
    if (used && step === 'on') sendCast('stop', null)
    used = started = over = false
    sendTo()
  },
  end() {
    this.leave()
    giveUp('')
  },
}
