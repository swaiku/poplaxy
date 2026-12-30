// Phone side of playing on a TV. The page stays the one of the phone, with its progress and its next episodes:
// only the engine is elsewhere, behind the same contract (see docs/player-contract.md).
import { t } from '$lib/i18n'
import { cast as sendCast, castSources, castTo, findTvs, openTv, tvCode } from '$lib/platform'
import { toast } from '$lib/state/app.svelte'
import type { PlayerState } from '$lib/types'
import { getJson } from '$lib/utils/http'
import { timer } from '$lib/utils/timer'
import { isCastable, type CastAnswer, type Tv } from './cast'
import { player, sendTo } from './engine.svelte'

const LOST = 6 // answers in a row that are missing, at least 1 s apart, before giving up
const OPENING = 25_000 // ms for Poplaxy to answer once opened: about 6 on a stick
const AGAIN = 1000 // ms before looking for it again

let tvs = $state.raw<Tv[]>([])
let tv = $state.raw<Tv>()
let step = $state<'' | 'connecting' | 'opening' | 'code' | 'wrong' | 'asking' | 'refused' | 'busy' | 'silent' | 'missing' | 'on'>('')
let over = $state(false)
let used = false // the player of this phone sends its commands to the TV
let started = false // and the TV did play its video
let missed = 0
let screen = 0 // px
let onready: (() => void) | undefined

let looking = false // the list is on the screen
let trying = false // an address that may be the one from before it was closed
const late = timer()
const again = timer()

window.__tvs = (found) => {
  tvs = found
  if (step !== 'opening' || trying) return
  const address = found.find((x) => x.name === tv?.name)?.address
  if (!address) return
  trying = true
  castTo(address)
}
/** Opens Poplaxy on the TV, then waits for it to answer. */
function open(host: string) {
  step = 'opening'
  trying = true // until it is opened
  openTv(host)
}
window.__opened = (how) => {
  if (!tv) return
  if (how === 'silent') return giveUp('silent')
  if (how !== 'opened') return void (step = how)
  step = 'opening'
  late.start(() => giveUp('missing'), OPENING)
  search()
}
function search() {
  trying = false
  findTvs(true)
}
window.__cast = (answer) => {
  if (!tv) return
  if (step === 'on') follow(answer)
  else if (!answer) {
    castTo('')
    if (step === 'opening') again.start(search, AGAIN)
    else if (step === 'connecting' && tv.host) {
      open(tv.host) // it was closed since
    } else giveUp('silent')
  } else if (answer.status === 'refused' || answer.status === 'busy') giveUp(answer.status)
  else if (answer.status === 'asking') {
    late.clear()
    step = 'asking'
  } else {
    settle()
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

/** Nothing to open any more. */
function settle() {
  late.clear()
  again.clear()
  openTv('')
  if (!looking) findTvs(false)
}
function giveUp(reason: typeof step) {
  settle()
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
  /** The code of the TV has to be typed. */
  get typing() {
    return step === 'code' || step === 'wrong'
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
    looking = on
    if (on) tvs = []
    if (on && !tv) step = '' // how the last try went
    if (on || !tv || step === 'on') findTvs(on)
  },
  connect(to: Tv, ready?: () => void) {
    this.leave()
    giveUp('connecting')
    tv = to
    onready = ready
    if (to.address) castTo(to.address)
    else if (to.host) open(to.host)
  },
  /** The code the TV shows the first time. */
  confirm(code: string) {
    step = 'opening'
    tvCode(code)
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
