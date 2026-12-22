import { t } from '$lib/i18n'
import { pick } from '$lib/player/streams'
import type { Meta, ProgressEntry, Stream, Video } from '$lib/types'
import { firstVideo, updateProgress, type Position } from '$lib/utils/progress'
import { app, save, toast } from './app.svelte'
import { fetchMeta, fetchStreams } from './catalog'
import { push } from './navigation'

export const play = (meta: Meta, video: Video, stream: Stream, start?: number) => push('player', { meta, video, stream, start })

export function saveProgress(position: Position) {
  app.progress = updateProgress(app.progress, position)
  save('progress', app.progress)
}

export function forget(id: string) {
  app.progress = app.progress.filter((e) => e.meta.id !== id)
  save('progress', app.progress)
}

// The saved details are trimmed: the full ones are needed to know the next episode.
export async function markWatched(entry: ProgressEntry) {
  const meta = (entry.meta.type === 'series' && (await fetchMeta(entry.meta.type, entry.meta.id))) || entry.meta
  saveProgress({ meta, video: entry.video, pos: 1, dur: 1, credits: 0, source: entry.source })
}

/** Starts a title from "Continue watching" without going through its page. */
export async function resume(entry: Pick<ProgressEntry, 'meta' | 'video'> & Partial<ProgressEntry>, start = entry.pos) {
  const page = app.stack.at(-1)
  const [meta, { streams }] = await Promise.all([fetchMeta(entry.meta.type, entry.meta.id), fetchStreams(entry.meta.type, entry.video.id)])
  if (app.stack.at(-1) !== page) return // went elsewhere during the search
  const stream = pick(streams, entry.source)
  if (!stream) return toast(t('No source available for this title right now'))
  play(meta ?? entry.meta, entry.video, stream, start)
}

/** Starts a title from the home page: where it was left, otherwise from the beginning. */
export async function watch(meta: Meta) {
  const started = app.progress.find((e) => e.meta.id === meta.id)
  if (started) return resume(started)
  const page = app.stack.at(-1)
  const video = firstVideo(meta) ?? firstVideo((await fetchMeta(meta.type, meta.id)) ?? meta)
  if (app.stack.at(-1) !== page) return
  return video ? resume({ meta, video }) : toast(t('No episode of this series yet'))
}
