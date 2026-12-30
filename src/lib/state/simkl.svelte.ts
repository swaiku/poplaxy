// Keeps the progress, what was seen, the ratings and the lists of a profile the same on every device, through its Simkl account.
// What to change on each side is decided in utils/simkl.ts.
import about from 'virtual:about'
import { t } from '$lib/i18n'
import { phone, platform } from '$lib/platform'
import { player } from '$lib/player/engine.svelte'
import { GUEST, keyOf } from '$lib/utils/profiles'
import * as S from '$lib/utils/simkl'
import { load, write } from '$lib/utils/storage'
import { timer } from '$lib/utils/timer'
import type { ProgressEntry, Video } from '$lib/types'
import { app, save, toast } from './app.svelte'
import { checkWaiting } from './playback'

/** Of the app registered on simkl.com, "Mobile, desktop & browser apps". It is not a secret. Without it, Simkl is not offered. */
const CLIENT_ID = '80546d45aee287266ab20c287e937dea0e8930b426d5407073bd41ba5c227fca'

const API = 'https://api.simkl.com'
const APP = `client_id=${CLIENT_ID}&app-name=poplaxy&app-version=${about.version}`
// Times in ms.
const TIMEOUT = 60_000 // the first answer holds the whole library
const WRITE_GAP = 1100 // one write per second at most
const LOCKED = 5000 // the write before is not over
const LOOK_AGAIN = 15 * 60_000 // asked by Simkl, when nothing changed here
const AFTER_CHANGE = 1000
const AFTER_FAILURE = 5 * 60_000
const STARTED = 10_000 // of playback: not for a video opened by mistake
const WATCHED = 93 // %, as in progress.ts. Simkl uses it for a video that was started, and never said to be stopped
const DAY = 24 * 3600_000
const SCOPE = 'media:read media:write'
const STATUSES = ['watching', 'plantowatch', 'hold', 'completed', 'dropped']
const EPISODES = 'extended=full,full_anime_seasons&episode_watched_at=yes&include_all_episodes=yes'

interface Access {
  token: string
  refresh: string
  /** In ms. */
  expires: number
}
interface Account {
  access: Access
  /** Nothing until the first answer. */
  known?: S.Known
  /** What was seen before the connection is still being sent. */
  past?: boolean
}
interface Code {
  text: string
  /** Page to approve it, and the same with the code already typed. */
  page: string
  link: string
}

const key = (profile = app.profile) => keyOf('simkl', profile)
const read = (profile?: string) => (app.profile === GUEST ? null : load<Account | null>(key(profile), null))

let version = $state(0) // changes with the account, which is only in localStorage
const connected = $derived.by(() => (void version, !!read()))
let code = $state.raw<Code>()
let busy = $state(false)
let failed = $state(false)

export const simkl = {
  available: !!CLIENT_ID && platform.accounts,
  get connected() {
    return connected
  },
  /** To approve on a phone or a computer. */
  get code() {
    return code
  },
  get busy() {
    return busy
  },
  /** The last time did not work: it is tried again later. */
  get failed() {
    return failed
  },
}

/** Page of a title on Simkl, for whoever has an account. Simkl finds it by its id. */
export function simklPage(id: string) {
  const ids = connected && S.idsOf(id)
  return ids ? `${API}/redirect?to=simkl&${new URLSearchParams(ids)}&${APP}` : undefined
}

/* --- Requests --- */

class Refused extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(`HTTP ${status} ${reason}`)
  }
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${API}/${path}${path.includes('?') ? '&' : '?'}${APP}`
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) })
  const text = await r.text()
  if (r.ok) return JSON.parse(text || 'null')
  let reason = ''
  try {
    reason = String(JSON.parse(text).error).toLowerCase()
  } catch {
    // not JSON
  }
  throw new Refused(r.status, reason)
}

const authorize = (path: string, fields: Record<string, string>) =>
  request<{ access_token: string; refresh_token: string; expires_in: number; scope?: string }>(path, {
    method: 'POST',
    body: new URLSearchParams({ client_id: CLIENT_ID, ...fields }),
  })
const accessOf = (r: Awaited<ReturnType<typeof authorize>>): Access => ({
  ...{ token: r.access_token, refresh: r.refresh_token, expires: Date.now() + r.expires_in * 1000 },
})

/** Someone who disconnected or changed profile in the meantime: whatever was being done stops there. */
class Stopped extends Error {}

/** The requests of one account, one after the other. */
function session(profile: string) {
  const { refresh } = read(profile)!.access
  function account() {
    const now = app.profile === profile ? read(profile) : null
    if (now?.access.refresh !== refresh) throw new Stopped()
    return now
  }
  const keep = (patch: Partial<Account>) => write(key(profile), { ...account(), ...patch })

  async function renew() {
    try {
      keep({ access: accessOf(await authorize('oauth2/token', { grant_type: 'refresh_token', refresh_token: refresh })) })
    } catch (e) {
      if (!(e instanceof Refused) || e.reason !== 'invalid_grant') throw e
      account()
      localStorage.removeItem(key(profile)) // the access was taken away on simkl.com, or not used for six months
      version++
      toast(t('Simkl is no longer connected.'))
      throw new Stopped()
    }
  }

  let written = 0
  async function ask<T>(path: string, body?: unknown, method = body ? 'POST' : 'GET', again = true): Promise<T> {
    if (account().access.expires - Date.now() < DAY) await renew()
    if (method !== 'GET') {
      await wait(Math.max(0, written + WRITE_GAP - Date.now())) // too far in the past, it would wrap around into days
      written = Date.now()
    }
    const headers: Record<string, string> = { Authorization: `Bearer ${account().access.token}` }
    if (body) headers['Content-Type'] = 'application/json'
    try {
      const answer = await request<T>(path, { method, headers, body: body ? JSON.stringify(body) : undefined })
      account()
      return answer
    } catch (e) {
      if (!again || !(e instanceof Refused)) throw e
      if (e.status === 401) await renew()
      else if (e.status === 400 && e.reason === 'rate_limit') await wait(LOCKED)
      else throw e
      return ask(path, body, method, false)
    }
  }
  return { account, keep, ask }
}
type Session = ReturnType<typeof session>

/* --- Connection --- */

let attempt = 0
/** Shows a code, then waits for it to be approved. */
export async function connect() {
  const mine = ++attempt
  const { profile } = app
  const wanted = () => mine === attempt && app.profile === profile
  busy = true
  try {
    const r = await request<{
      device_code: string
      user_code: string
      verification_uri: string
      verification_uri_complete: string
      expires_in: number
      interval: number
    }>('oauth2/device', { method: 'POST', body: new URLSearchParams({ client_id: CLIENT_ID, scope: SCOPE }) })
    if (!wanted()) return
    code = { text: r.user_code, page: r.verification_uri, link: r.verification_uri_complete }
    const access = await approval(r.device_code, r.interval * 1000, Date.now() + r.expires_in * 1000, wanted)
    if (!access) return
    write(key(profile), { access } satisfies Account)
    version++
    retryAt = 0
    void sync()
  } catch (e) {
    if (!wanted()) return
    const late = e instanceof Refused && e.reason === 'expired_token'
    toast(late ? t('The code has expired. Try again.') : t('{name} cannot be reached. Check the connection.', { name: 'Simkl' }))
  } finally {
    if (mine === attempt) cancel()
  }
}

export function cancel() {
  attempt++
  code = undefined
  busy = running
}

/** Nothing when nobody waits for it anymore. Simkl does not tell a refusal: the code ends up expiring. */
async function approval(device: string, interval: number, until: number, wanted: () => boolean) {
  const grant = { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: device }
  while (Date.now() < until) {
    await wait(interval)
    if (!wanted()) return
    try {
      const access = accessOf(await authorize('oauth2/token', grant))
      return wanted() ? access : undefined
    } catch (e) {
      // A connection lost for a moment, while going to the phone.
      if (e instanceof Refused && e.reason === 'slow_down') interval += 5000
      else if (e instanceof Refused && e.reason !== 'authorization_pending') throw e
    }
  }
  throw new Refused(400, 'expired_token')
}

/** What is on this device and on Simkl stays there. */
export function disconnect() {
  const account = read()
  if (!account) return
  localStorage.removeItem(key())
  version++
  failed = false
  authorize('oauth2/revoke', { token: account.access.refresh }).catch(() => {}) // forgotten here anyway
}

/** Series taken out of "Continue watching": without this they would still be watched on Simkl, and come back from there. */
export function shelve(entries: ProgressEntry[]) {
  const account = read()
  const ids = entries.flatMap(({ meta }) => (meta.type === 'series' ? meta.id : []))
  if (account?.known && ids.length) write(key(), { ...account, known: S.shelve(account.known, ids) } satisfies Account)
}

/** After a backup: what is missing in it was not removed by anyone. Both sides are added up again. */
export function forgetKnown() {
  for (const { id } of [...app.profiles, ...load<{ id: string }[]>('profiles', [])]) {
    const account = read(id)
    if (account) write(key(id), { access: account.access })
  }
}

/* --- Sync --- */

const local = (): S.Local =>
  $state.snapshot({
    ...{ progress: app.progress, seen: app.seen, watchlist: app.watchlist, dropped: app.dropped, ratings: app.ratings },
  }) as S.Local

let running = false
// In ms. The first one is that of a profile.
let look = { profile: '', at: 0 } // when to ask again if nothing changes here
let retryAt = 0
let shown: { profile: string; id: string } | undefined // video Simkl shows as being watched
const soon = timer()
const playing = () => app.stack.at(-1)?.page === 'player' && !player.paused
/** At the end of what is being asked: what changed in the meantime was not seen. It asks nothing when nothing did. */
const release = () => {
  running = busy = false
  soon.start(sync, AFTER_CHANGE)
}

/** Not while a video plays: its place is sent once it stops. */
async function sync() {
  const { profile } = app
  const account = read()
  if (running || !account || playing() || Date.now() < retryAt) return
  const early = look.profile === profile && Date.now() < look.at
  if (account.known && early && !shown && S.isEmpty(S.changes(local(), account.known))) return
  running = busy = true
  try {
    const s = session(profile)
    await receive(s)
    await finish(s)
    await give(s)
    look = { profile, at: Date.now() + LOOK_AGAIN }
    failed = false
    void checkWaiting()
  } catch (e) {
    if (!(e instanceof Stopped)) {
      failed = true
      retryAt = Date.now() + AFTER_FAILURE
    }
  } finally {
    release()
  }
}

/** Asked for by hand: everything is read again, which also brings back what is missing here. */
export async function syncNow() {
  retryAt = look.at = 0
  await sync()
  // Only once what changed here was sent: a removal Simkl does not know of would come back.
  if (look.profile !== app.profile || look.at < Date.now() || !connected) return
  write(key(), { access: read()!.access } satisfies Account)
  await sync()
}

/** Everything is asked for before anything is changed. */
async function receive({ account, keep, ask }: Session) {
  const before = account().known?.activities
  // Read first: what changes in the meantime comes the next time.
  const activities = await ask<S.Activities>('sync/activities')
  const what = S.moved(before, activities)
  const libraries: S.Library[] = []
  if (!before) for (const type of ['shows', 'movies', 'anime']) libraries.push(...(await whole(ask, type)))
  else if (what.lists) libraries.push(await ask<S.Library>(`sync/all-items?${EPISODES}&date_from=${encodeURIComponent(before.all ?? '')}`))
  const rated = what.rated ? await ask<S.Library>(`sync/ratings?date_from=${encodeURIComponent(before!.all ?? '')}`) : undefined
  const all = what.removed ? await ask<S.Library>('sync/all-items?extended=simkl_ids_only') : undefined
  const paused = what.paused ? await ask<S.Session[]>('sync/playback') : undefined
  // An answer cut short must not look like an empty account.
  if ((what.removed && (!all || typeof all !== 'object')) || (what.paused && !Array.isArray(paused))) throw new Error('Unexpected answer')

  const mine = local()
  let both = { local: mine, known: account().known ?? S.NOTHING_KNOWN }
  for (const library of libraries) both = S.applyLibrary(both, library ?? {})
  for (const library of [...libraries, rated]) both = S.applyRatings(both, library ?? {})
  if (all) both = S.applyRemovals(both, all)
  if (paused) both = S.applySessions(both, paused)
  // The data first: if it does not fit, what is known must not say that it is there.
  for (const list of ['progress', 'seen', 'watchlist', 'dropped', 'ratings'] as const) {
    if (both.local[list] === mine[list] || JSON.stringify(both.local[list]) === JSON.stringify(mine[list])) continue
    save(list, both.local[list])
    Object.assign(app, { [list]: both.local[list] })
  }
  keep({ known: { ...both.known, activities }, ...(before ? {} : { past: true }) })
}

/** The library of one type. In several answers when it is too large for one. */
async function whole(ask: Session['ask'], type: string) {
  try {
    return [await ask<S.Library>(`sync/all-items/${type}?${EPISODES}`)]
  } catch (e) {
    if (!(e instanceof Refused) || e.reason !== 'max_items') throw e
  }
  const parts: S.Library[] = []
  for (const status of STATUSES) {
    if (type === 'movies' && (status === 'watching' || status === 'hold')) continue
    parts.push(await ask<S.Library>(`sync/all-items/${type}/${status}?${EPISODES}`))
  }
  return parts
}

/** Once over, a video must not look like it is still being watched. Simkl then knows that it was seen. */
async function finish({ account, keep, ask }: Session) {
  if (!shown) return
  const { profile, id } = shown
  if (profile === app.profile && app.seen.includes(id) && !app.progress.some((e) => e.video.id === id)) {
    await ask('scrobble/stop', S.placeBody({ video: { id }, pos: 1, dur: 1 })).catch(ignoreMissing)
    keep({ known: S.sentIds(account().known!, [id]) })
  }
  shown = undefined
}

/** What went through is written down at once. */
async function give({ account, keep, ask }: Session) {
  const learn = (change: (known: S.Known) => S.Known) => keep({ known: change(account().known!) })
  const { watched, unwatched, planned, unplanned, dropped, resumed, shelved, rated, unrated, paused, ended } = S.changes(
    local(),
    account().known!,
  )
  for (const titles of S.batches(resumed)) {
    await ask('sync/add-to-list', S.resumedBody(titles))
    learn((known) => S.sentResumed(known, titles))
  }
  for (const ids of S.byTitle(watched)) {
    await ask('sync/history', S.historyBody(ids, account().past))
    learn((known) => S.sentIds(known, ids))
  }
  keep({ past: false })
  for (const ids of S.byTitle(unwatched)) {
    await ask('sync/history/remove', S.historyBody(ids))
    learn((known) => S.removedIds(known, ids))
  }
  for (const metas of S.batches(planned)) {
    await ask('sync/add-to-list', S.listBody(metas, 'plantowatch'))
    learn((known) => S.sentPlans(known, metas))
  }
  for (const ids of S.batches(unplanned)) {
    await ask('sync/history/remove', S.removeBody(ids, account().known!))
    learn((known) => S.removedPlans(known, ids))
  }
  // After what was seen, which would put it back in those being watched.
  for (const metas of S.batches(dropped)) {
    await ask('sync/add-to-list', S.listBody(metas, 'dropped'))
    learn((known) => S.sentDrops(known, metas))
  }
  for (const titles of S.batches(shelved)) {
    await ask('sync/add-to-list', S.resumedBody(titles))
    learn((known) => S.sentResumed(known, titles))
  }
  if (account().known!.shelved?.length) learn((known) => S.unshelve(known, local().progress))
  for (const ratings of S.batches(rated)) {
    await ask('sync/ratings', S.ratingBody(ratings))
    learn((known) => S.sentRatings(known, ratings))
  }
  for (const ids of S.batches(unrated)) {
    await ask('sync/ratings/remove', S.unratedBody(ids, account().known!))
    learn((known) => S.removedRatings(known, ids))
  }
  // Before the new ones: Simkl keeps a single place per title.
  for (const { video, id } of ended) {
    await ask(`sync/playback/${id}`, undefined, 'DELETE').catch(ignoreMissing)
    learn((known) => S.removedPause(known, video))
  }
  for (const entry of paused) {
    const answer = await ask<{ id?: number }>('scrobble/pause', S.placeBody(entry)).catch(ignoreMissing)
    learn((known) => S.sentPause(known, entry, answer?.id))
  }
}

/** A title Simkl does not have, or was already told about: asking again would not help. */
function ignoreMissing(e: unknown): undefined {
  if (!(e instanceof Refused) || ![404, 409].includes(e.status)) throw e
}

/** During playback: shows the video as being watched on Simkl, which moves its place along by itself until it is paused. */
export function tellSimkl(video: () => Video) {
  const starting = timer()
  const id = $derived(connected && playing() && player.dur > 0 && S.isKnown(video().id) ? video().id : undefined)
  $effect(() => {
    if (id) starting.start(tell, STARTED)
    return starting.clear
  })
  async function tell() {
    const known = read()?.known
    if (!known || Date.now() < retryAt) return
    if (running) return starting.start(tell, STARTED)
    running = true
    try {
      const s = session(app.profile)
      const { account, keep, ask } = s
      await finish(s) // the episode before, when this one started by itself
      const place = { video: video(), pos: player.pos, dur: player.dur }
      await ask(`scrobble/start?min_progress=${WATCHED}`, S.placeBody(place)).catch(ignoreMissing)
      shown = { profile: app.profile, id: place.video.id }
      keep({ known: S.removedPause(account().known!, place.video.id) }) // Simkl forgets where it was paused
    } catch {
      // only for show: the place is sent when the video stops
    } finally {
      release()
    }
  }
}

/** At startup, when something changes, and when coming back. */
export function followSimkl() {
  if (!simkl.available || phone) return
  $effect(() => {
    void [app.progress, app.seen, app.watchlist, app.dropped, app.ratings]
    if (connected && !playing()) soon.start(sync, AFTER_CHANGE)
    else soon.clear()
  })
  document.addEventListener('visibilitychange', () => connected && sync())
}
