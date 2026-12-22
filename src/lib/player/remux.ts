// Plays a stream converted by the gateway (server/media.ts): the pieces received feed the <video> element.
import type { ConvertRequest, MediaInfo, MediaSourceRequest, TrackId, VideoInfo } from '$lib/types'

const json = (path: string, body: object, signal?: AbortSignal) =>
  fetch(`./_media/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })

let available: Promise<boolean> | undefined
/** Does the gateway answer? There is none on a static host. */
export const hasGateway = () =>
  (available ??=
    'MediaSource' in globalThis
      ? json('ping', {}).then(
          (r) => r.status === 204,
          () => false,
        )
      : Promise.resolve(false))

export const probe = (source: MediaSourceRequest): Promise<MediaInfo | null> =>
  json('probe', source).then(
    (r) => (r.ok ? r.json() : null),
    () => null,
  )

const H264: Record<string, string> = { 'Constrained Baseline': '42E0', Baseline: '4200', Main: '4D00', High: '6400', 'High 10': '6E00' }

/** Codec name as the browser understands it; empty when the picture has to be converted. */
export function codecName({ codec, profile, level, pixels = '' }: VideoInfo) {
  const bits = pixels.includes('10') ? '10' : '08'
  const two = (n: number) => String(n).padStart(2, '0')
  const known = (names: Record<string, string>) => names[profile] ?? ''
  if (codec === 'h264') return H264[profile] ? `avc1.${H264[profile]}${level.toString(16).toUpperCase().padStart(2, '0')}` : ''
  if (codec === 'hevc') return known({ Main: `hvc1.1.6.L${level}.B0`, 'Main 10': `hvc1.2.4.L${level}.B0` })
  if (codec === 'av1' && profile === 'Main') return `av01.0.${two(Math.max(0, level))}M.${bits}`
  if (codec === 'vp9') return known({ 'Profile 0': 'vp09.00.41.08', 'Profile 2': 'vp09.02.41.10' })
  return ''
}
const playable = (codecs: string) => MediaSource.isTypeSupported(`video/mp4; codecs="${codecs}"`)
const canCopy = (video: VideoInfo) => !!codecName(video) && playable(codecName(video))

export type ProbedVideo = MediaInfo & { video: VideoInfo }

/** Can the browser read this file as it is without losing anything (sound, tracks, subtitles)? */
export const isDirect = (info: ProbedVideo) =>
  info.format.includes('mp4') &&
  canCopy(info.video) &&
  info.audio.length < 2 &&
  !info.subs.length &&
  info.audio.every((a) => ['aac', 'mp3', 'opus', 'flac'].includes(a.codec))

const AHEAD = 60 // seconds loaded in advance

interface Events {
  /** The stream restarts elsewhere. */
  onopen(): void
  /** Subtitle lines, as WebVTT. */
  onlines(text: string): void
  onfail(): void
}

export interface Flow {
  audio: number
  sub: TrackId | null
  start(at: number): void
  open(at: number, follow?: boolean): Promise<void>
  seek(at: number): void
  stop(): void
}

export function remux(el: HTMLVideoElement, source: MediaSourceRequest, info: ProbedVideo, { onopen, onlines, onfail }: Events): Flow {
  const copy = canCopy(info.video) && info.video.codec
  const codecs = [copy ? codecName(info.video) : 'avc1.64002A', info.audio.length && 'mp4a.40.2'].filter(Boolean).join(', ')
  const media = new MediaSource()
  let buffer: SourceBuffer
  let job: AbortController | undefined
  const flow: Flow = { audio: 0, sub: null, start, open, seek, stop }

  const until = (target: EventTarget, names: string[], signal: AbortSignal) =>
    new Promise<void>((resolve) => {
      const done = () => {
        for (const n of names) target.removeEventListener(n, done)
        signal.removeEventListener('abort', done)
        resolve()
      }
      for (const n of names) target.addEventListener(n, done)
      signal.addEventListener('abort', done)
      if (signal.aborted) done()
    })
  const idle = async (signal: AbortSignal) => {
    while (buffer.updating && !signal.aborted) await until(buffer, ['updateend'], signal)
  }
  /** End of the loaded range that holds this time, 0 when it is not loaded. */
  const holds = (at: number) => {
    for (let i = 0; i < el.buffered.length; i++) if (at >= el.buffered.start(i) && at < el.buffered.end(i)) return el.buffered.end(i)
    return 0
  }

  async function append(data: Uint8Array<ArrayBuffer>, signal: AbortSignal) {
    while (!signal.aborted) {
      try {
        buffer.appendBuffer(data)
        return await idle(signal)
      } catch (e) {
        if (!(e instanceof DOMException) || e.name !== 'QuotaExceededError') throw e
        // Memory is full: drop what has been watched, otherwise wait for playback to move on.
        const seen = el.currentTime - 10
        if (buffer.buffered.length && buffer.buffered.start(0) < seen) {
          buffer.remove(0, seen)
          await idle(signal)
        } else await until(el, ['timeupdate', 'seeking'], signal)
      }
    }
  }

  // Restarts the conversion from there. `follow`: continues a stream that was cut, keeping what is already loaded.
  async function open(at: number, follow = false): Promise<void> {
    job?.abort()
    job = new AbortController()
    const { signal } = job
    try {
      await idle(signal)
      if (signal.aborted) return
      if (!follow) {
        if (media.readyState === 'open') buffer.abort() // forgets a piece received halfway
        buffer.remove(0, Infinity)
        await idle(signal)
        if (signal.aborted) return
        el.currentTime = at
        onopen()
      }
      const { video, audio, subs } = info
      const request: ConvertRequest = {
        ...source,
        start: Math.max(0, at - 0.5), // half a second early, so that the exact frame asked for is covered
        video: video.index,
        copy,
        hdr: video.hdr,
        audio: audio[flow.audio]?.index,
        sub: subs.find((s) => s.index === flow.sub)?.index,
      }
      const r = await json('stream', request, signal)
      if (!r.ok || !r.body) throw new Error('conversion refused')
      let placed = follow
      const text = new TextDecoder()
      let pending = ''
      for await (const { kind, data } of frames(r.body.getReader())) {
        if (signal.aborted) return
        if (kind === 1) {
          pending += text.decode(data, { stream: true })
          const end = pending.lastIndexOf('\n\n')
          if (end >= 0 && flow.sub !== null) onlines(pending.slice(0, end))
          if (end >= 0) pending = pending.slice(end + 2)
          continue
        }
        await append(data, signal)
        if (signal.aborted) return
        // No picture right before (badly indexed file): start from the first one available.
        if (!placed && el.buffered.length) {
          placed = true
          if (el.buffered.start(0) > at) el.currentTime = el.buffered.start(0)
        }
        while (holds(el.currentTime) > el.currentTime + AHEAD && !signal.aborted) await until(el, ['timeupdate', 'seeking'], signal)
      }
      if (signal.aborted) return
      const end = el.buffered.length ? el.buffered.end(el.buffered.length - 1) : 0
      if (!end) throw new Error('nothing received')
      if (end < info.dur - 5 && end > at + 1) return open(end, true) // the source was cut on the way
      if (pending && flow.sub !== null) onlines(pending)
      media.endOfStream()
    } catch {
      if (!signal.aborted) onfail()
    }
  }

  function seek(at: number) {
    if (holds(at)) el.currentTime = at
    else open(at)
  }
  function stop() {
    job?.abort()
    URL.revokeObjectURL(el.src)
  }
  function start(at: number) {
    el.src = URL.createObjectURL(media)
    media.addEventListener('sourceopen', () => {
      if (buffer) return
      media.duration = info.dur || Infinity
      buffer = media.addSourceBuffer(`video/mp4; codecs="${codecs}"`)
      open(at)
    })
  }
  return flow
}

interface Reader {
  read(): Promise<{ done: boolean; value?: Uint8Array }>
}

// Splits the answer of the gateway: [kind][length on 4 bytes][data]. Kind 0 is video, 1 is subtitles.
export async function* frames(reader: Reader) {
  let left = new Uint8Array(0)
  for (;;) {
    const { done, value } = await reader.read()
    if (done || !value) return
    const all = new Uint8Array(left.length + value.length)
    all.set(left)
    all.set(value, left.length)
    let i = 0
    while (all.length - i >= 5) {
      const size = new DataView(all.buffer, i + 1).getUint32(0)
      if (all.length - i - 5 < size) break
      yield { kind: all[i], data: all.slice(i + 5, i + 5 + size) }
      i += 5 + size
    }
    left = all.slice(i)
  }
}
