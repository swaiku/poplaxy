// TV side of playing from a phone: called by CastReceiver.kt. A phone has to be accepted once on the TV.
import { flushSync } from 'svelte'
import { platform, screenHeight } from '$lib/platform'
import { relay, type CastStatus } from '$lib/player/cast'
import { player, send } from '$lib/player/engine.svelte'
import type { LoadRequest } from '$lib/types'
import { load, write } from '$lib/utils/storage'
import { timer } from '$lib/utils/timer'
import { app, setPref } from './app.svelte'
import { radio } from './listening.svelte'
import { push } from './navigation'

const QUIET = 60_000 // ms after a refusal, during which no phone can ask
const GONE = 5000 // ms: the phone that asked is no longer waiting

interface Phone {
  code: string
  name: string
}

/** Not in the backups: another device would let these phones in too. */
let known = load<Phone[]>('casters', [])
let asking = $state.raw<Phone>()
let from = $state('')
let title = $state('')
let owner = '' // code of the phone that plays
let quietUntil = 0
const waiting = timer()

export const receiver = {
  /** Phone waiting to be accepted. */
  get asking() {
    return asking
  },
  /** Name of the phone that plays. */
  get from() {
    return from
  },
  get title() {
    return title
  },
  answer(yes: boolean) {
    if (!asking) return
    if (yes) write('casters', (known = [...known, asking]))
    else quietUntil = Date.now() + QUIET
    asking = undefined
  },
  /** The screen is closed. */
  left() {
    owner = ''
    send('stop', null)
  },
  /** Turning it off also forgets the phones. */
  allow(on: boolean) {
    setPref('castable', on)
    if (!on) write('casters', (known = []))
    asking = undefined
    if (!on) leave('cast')
  },
}

const PLAYING = ['player', 'listen', 'cast']
function leave(...pages: string[]) {
  const stack = app.stack.filter((entry) => !pages.includes(entry.page))
  app.stack = stack.length ? stack : [{ page: 'home', props: {} }]
  flushSync() // there is a single engine: what was playing stops it on its way out
}

function start({ code, name }: Phone, request: LoadRequest) {
  if (owner !== code) {
    leave(...PLAYING)
    radio.close()
  }
  owner = code
  from = name
  title = request.title
  send('load', request)
  if (app.stack.at(-1)!.page !== 'cast') push('cast', {})
}

function ask(phone: Phone): CastStatus {
  if (Date.now() < quietUntil) return 'refused'
  const isFree = !asking && !radio.asleep && !['player', 'cast', 'welcome'].includes(app.stack.at(-1)!.page)
  if (asking?.code !== phone.code) {
    if (!isFree || document.querySelector('#app > main:not([inert]) [data-modal]')) return 'busy'
    asking = phone
  }
  waiting.start(() => (asking = undefined), GONE)
  return 'asking'
}

if (platform.phoneSetup) {
  window.cast = (code, name, command, value) => {
    const phone = { code, name }
    if (!app.prefs.castable) return { status: 'refused' }
    if (!known.some((p) => p.code === code)) return { status: ask(phone) }
    if (command === 'load') relay(command, value, (_, request) => start(phone, request as LoadRequest))
    else if (owner === code) {
      if (command === 'stop') leave('cast')
      else relay(command, value, send)
      // Media3 only confirms them later: without this, the phone would see the past for a moment.
      if (command === 'pause' && typeof value === 'boolean') player.paused = value
      if (command === 'seek' && typeof value === 'number') player.pos = value
    }
    return owner === code ? { status: 'playing', state: $state.snapshot(player) } : { status: 'ready', screen: screenHeight() }
  }
}
