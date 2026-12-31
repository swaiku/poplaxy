import { t } from '$lib/i18n'
import { pick } from '$lib/player/streams'
import type { Meta, ProgressEntry, Stream, Video } from '$lib/types'
import {
  alongside,
  brief,
  firstVideo,
  isOver,
  isWatched,
  markTitle,
  moveOn,
  toggled,
  toVideo,
  updateProgress,
  watchable,
  withTitle,
  type Position,
} from '$lib/utils/progress'
import { write } from '$lib/utils/storage'
import { app, personal, save, toast } from './app.svelte'
import { keyOf } from '$lib/utils/profiles'
import { fetchMeta, fetchStreams } from './catalog'
import { push } from './navigation'

export const play = (meta: Meta, video: Video, stream: Stream, start?: number) => push('player', { meta, video, stream, start })

export function saveProgress(position: Position) {
  for (const id of app.together) {
    const next = alongside(personal(id), position)
    if (!next) continue
    write(keyOf('progress', id), next.progress)
    write(keyOf('seen', id), next.seen)
  }
  setProgress(updateProgress(app.progress, position))
  pickUp(position.meta.id)
  if (!isOver(position) || app.seen.includes(position.video.id)) return
  setSeen(withTitle([...app.seen, position.video.id], position.meta))
}

function setProgress(progress: ProgressEntry[]) {
  app.progress = progress
  save('progress', progress)
}
function setSeen(seen: string[]) {
  app.seen = seen
  save('seen', seen)
}
/** With all its episodes known: some may have come out since it was watched. */
export function refreshTitle(meta: Meta) {
  setSeen(withTitle(app.seen, meta))
  setProgress(moveOn(app.progress, meta))
}

/** Looks for the next episode of the series watched up to the last one, one at a time to stay light on a TV. */
export async function checkWaiting() {
  const { profile } = app
  for (const { meta, waiting } of app.progress) {
    if (!waiting || waiting > Date.now()) continue
    const found = await fetchMeta(meta.type, meta.id)
    if (app.profile !== profile) return
    if (found) refreshTitle(found)
  }
}

export function toggleSeen(meta: Meta) {
  const on = !isWatched(meta, app.seen)
  setSeen(markTitle(app.seen, meta, on))
  const entry = app.progress.find((e) => e.meta.id === meta.id)
  if (!on) return entry?.waiting ? forget(meta.id) : undefined
  const last = meta.videos?.find((v) => v.id === watchable(meta).at(-1))
  const video = last ? toVideo(last) : firstVideo(meta)
  if (video) setProgress(updateProgress(app.progress, { meta, video, pos: 1, dur: 1, credits: 0, source: entry?.source }))
}

/** Adds the title to one of the user's own lists, or takes it away. */
export function toggle(list: 'watchlist' | 'liked', meta: Meta) {
  setList(list, toggled(app[list], meta))
  if (list === 'watchlist') pickUp(meta.id)
}
function setList(list: 'watchlist' | 'liked' | 'dropped', metas: Meta[]) {
  app[list] = metas
  save(list, metas)
}

/** Gives up on a title. */
export function drop(meta: Meta) {
  forget(meta.id)
  setList('dropped', [brief(meta), ...app.dropped.filter((m) => m.id !== meta.id)])
  setList(
    'watchlist',
    app.watchlist.filter((m) => m.id !== meta.id),
  )
}
/** Not given up on after all. */
function pickUp(id: string) {
  if (app.dropped.some((m) => m.id === id))
    setList(
      'dropped',
      app.dropped.filter((m) => m.id !== id),
    )
}

/** Without a `rating`, takes it away. */
export function rate({ id, type }: Meta, rating?: number) {
  const others = app.ratings.filter((r) => r.id !== id)
  app.ratings = rating ? [{ id, type, rating, at: Date.now() }, ...others] : others
  save('ratings', app.ratings)
}

export function forget(id: string) {
  setProgress(app.progress.filter((e) => e.meta.id !== id))
}

// The saved details are trimmed: the full ones are needed to know the next episode.
export async function markWatched(entry: ProgressEntry) {
  const meta = (entry.meta.type === 'series' && (await fetchMeta(entry.meta.type, entry.meta.id))) || entry.meta
  saveProgress({ meta, video: entry.video, pos: 1, dur: 1, credits: 0, source: entry.source })
}

/** Starts a title from "Continue watching" without going through its page. */
export async function resume(
  entry: Pick<ProgressEntry, 'meta' | 'video'> & Partial<ProgressEntry>,
  start = entry.percent ? undefined : entry.pos,
) {
  const page = app.stack.at(-1)
  const [found, result] = await Promise.all([fetchMeta(entry.meta.type, entry.meta.id), fetchStreams(entry.meta.type, entry.video.id)])
  if (app.stack.at(-1) !== page) return // went elsewhere during the search
  // The saved name may be in a better language than that of the addon.
  const meta = { ...entry.meta, ...found, name: entry.meta.name || found?.name || '' }
  const stream = pick(result.streams, entry.source)
  if (!stream && result.links.length) return push('sources', { meta, video: entry.video, request: Promise.resolve(result) })
  if (!stream) return toast(t('No source available for this title right now'))
  play(meta, entry.video, stream, start)
}

/** Starts a title from the home page: where it was left, otherwise from the beginning. */
export async function watch(meta: Meta) {
  const started = app.progress.find((e) => e.meta.id === meta.id && !e.waiting)
  if (started) return resume(started)
  const page = app.stack.at(-1)
  const video = firstVideo(meta) ?? firstVideo((await fetchMeta(meta.type, meta.id)) ?? meta)
  if (app.stack.at(-1) !== page) return
  return video ? resume({ meta, video }) : toast(t('No episode of this series yet'))
}
