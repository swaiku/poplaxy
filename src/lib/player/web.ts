// Browser engine, used outside the apps: the same commands and pieces of state as mpv and Media3, on a <video> element.
import type Hls from 'hls.js'
import type { Commands, LoadRequest, PlayerState, SubtitleStyle, Track, TrackId } from '$lib/types'
import { isHls } from './streams'
import { DEFAULT_STYLE, NORMAL_SIZE, toCss } from './subtitles'

interface Line {
  from: number
  to: number
  text: string
}
type Cue = VTTCue & Pick<Line, 'from' | 'to'>

let stage: HTMLElement | undefined
let video: HTMLVideoElement | undefined
let hls: Hls | undefined
let delay = 0
// Subtitles from an addon, and their address.
let track: TextTrack | undefined
let cues: Cue[] = []
let external = ''
let lifted = false
let looks: SubtitleStyle = DEFAULT_STYLE
let style: HTMLStyleElement | undefined

const emit = (patch: Partial<PlayerState>) => window.__player(patch)
const UNREADABLE = 'the source is unreachable or in a format the browser cannot read, try another one'

const commands: { [C in keyof Commands]: (value: Commands[C]) => unknown } = {
  load,
  stop,
  pause: (paused) => (paused ? video?.pause() : play()),
  seek(at) {
    if (video) video.currentTime = at
  },
  volume(value) {
    if (video) video.volume = value / 100
  },
  aspect: imageFormat,
  audio(id) {
    if (hls) hls.audioTrack = Number(id)
  },
  sub(id) {
    dropSubtitle()
    if (hls) hls.subtitleTrack = id === null ? -1 : Number(id)
    tracks()
  },
  addsub: ({ url }) => addSubtitle(url),
  subdelay(value) {
    delay = value
    for (const c of cues) [c.startTime, c.endTime] = [c.from + delay, c.to + delay]
  },
  substyle(value) {
    looks = value
    style ??= document.head.appendChild(document.createElement('style'))
    style.textContent = `video::cue { font: ${value.size * 100}% 'Inter Variable', sans-serif; ${toCss(value)} }`
    place()
  },
  surround() {}, // platform.engineOptions
  hwdec() {},
  lift(value) {
    lifted = value
    place()
  },
}

// These also make sense before a video is open.
const ALWAYS: (keyof Commands)[] = ['load', 'substyle', 'lift']

export function handle<C extends keyof Commands>(command: C, value: Commands[C]) {
  if (video || ALWAYS.includes(command)) commands[command](value)
}

async function load({ url, start, volume }: LoadRequest) {
  stop()
  delay = 0
  stage = document.createElement('div')
  stage.className = 'fixed inset-0 grid place-items-center bg-black'
  const el = (video = stage.appendChild(document.createElement('video')))
  el.className = 'size-full'
  el.playsInline = true
  el.volume = volume / 100
  document.body.prepend(stage) // below the interface, which is transparent during playback

  const report = (names: string, patch: () => Partial<PlayerState>) =>
    names.split(' ').forEach((n) => el.addEventListener(n, () => el === video && emit(patch())))
  report('timeupdate', () => ({ pos: el.currentTime }))
  report('progress timeupdate', () => ({ loaded: loadedTo(el) }))
  report('durationchange', () => ({ dur: Number.isFinite(el.duration) ? el.duration : 0 }))
  report('play pause', () => ({ paused: el.paused }))
  report('waiting seeking seeked canplay playing', () => ({ buffering: el.seeking || el.readyState < HTMLMediaElement.HAVE_FUTURE_DATA }))
  report('ended seeking', () => ({ ended: el.ended }))
  const failed = () => el === video && emit({ error: UNREADABLE })
  el.addEventListener('error', failed)
  el.addEventListener('loadedmetadata', () => el === video && tracks())

  // hls.js is only downloaded for an HLS source.
  const library = isHls(url) ? await import('hls.js').catch(() => null) : null
  if (el !== video) return // closed or replaced in the meantime
  if (library?.default.isSupported()) {
    const { default: Hls, Events, ErrorTypes } = library
    const opened = (hls = new Hls({ startPosition: start || -1 }))
    let recovered = false
    opened.on(Events.ERROR, (_, e) => {
      if (!e.fatal || el !== video) return
      if (e.type !== ErrorTypes.MEDIA_ERROR || recovered) return failed()
      recovered = true
      opened.recoverMediaError()
    })
    const refresh = () => {
      if (el === video && el.readyState) tracks()
    }
    for (const event of [
      Events.AUDIO_TRACKS_UPDATED,
      Events.AUDIO_TRACK_SWITCHED,
      Events.SUBTITLE_TRACKS_UPDATED,
      Events.SUBTITLE_TRACK_SWITCH,
    ] as const)
      opened.on(event, refresh)
    opened.loadSource(url)
    opened.attachMedia(el)
  } else {
    el.src = url
    el.currentTime = start
  }
  play()
}

/** End of the downloaded part around the current position: a jump leaves others behind. */
export function loadedTo({ buffered, currentTime }: Pick<HTMLVideoElement, 'buffered' | 'currentTime'>) {
  for (let i = 0; i < buffered.length; i++) if (buffered.start(i) <= currentTime && currentTime <= buffered.end(i)) return buffered.end(i)
  return 0
}

// When the browser refuses to play by itself, the interface shows the "Play" button.
const play = () => video?.play().catch((e: Error) => e.name === 'NotAllowedError' && emit({ paused: true }))

function stop() {
  dropSubtitle()
  hls?.destroy()
  const old = video
  hls = video = track = undefined
  old?.pause()
  old?.removeAttribute('src')
  old?.load() // stops the download
  stage?.remove()
}

function tracks() {
  const list = (type: Track['type'], items: { lang?: string; name?: string; title?: string }[] | undefined, current?: number): Track[] =>
    (items ?? []).map((x, id) => ({ id, type, lang: x.lang ?? '', title: x.name ?? x.title ?? '', selected: id === current, external: '' }))
  const named = (id: TrackId, type: Track['type'], selected: boolean, from = ''): Track => ({
    ...{ id, type, lang: '', title: '' },
    ...{ selected, external: from },
  })
  const audio = list('audio', hls?.audioTracks, hls?.audioTrack)
  emit({
    tracks: [
      // A plain file says nothing about its tracks: a single one, without a name.
      ...(audio.length ? audio : [named(0, 'audio', true)]),
      ...list('sub', hls?.subtitleTracks, hls?.subtitleTrack),
      ...(external ? [named('external', 'sub', true, external)] : []),
    ],
  })
}

function imageFormat(format: string) {
  if (!video) return
  const [w, h] = format.split(':').map(Number)
  const fit = format === 'fill' ? 'cover' : format === 'stretch' ? 'fill' : 'contain'
  video.style.cssText = h
    ? `object-fit: fill; height: auto; aspect-ratio: ${w / h}; width: min(100vw, ${(100 * w) / h}vh)`
    : `object-fit: ${fit}`
}

/* --- Subtitles --- */

const seconds = (time: string) =>
  time
    .replace(',', '.')
    .split(':')
    .reduce((sum, part) => sum * 60 + Number(part), 0)

/** Lines of an SRT or VTT file. */
export const parseSubtitles = (text: string): Line[] =>
  text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .flatMap((block) => {
      const m = block.match(/([\d:]+[,.]\d+) *--> *([\d:]+[,.]\d+).*\n([^]+)/)
      return m ? [{ from: seconds(m[1]), to: seconds(m[2]), text: m[3].replace(/\{\\[^}]*\}/g, '').trim() }] : []
    })

async function addSubtitle(url: string) {
  const el = video
  dropSubtitle()
  if (hls) hls.subtitleTrack = -1
  external = url
  tracks()
  const lines = await fetch(url)
    .then((r) => (r.ok ? r.text() : ''))
    .then(parseSubtitles, () => [])
  if (el !== video || external !== url) return // another choice was made in the meantime
  if (!lines.length) {
    external = ''
    return tracks()
  }
  addCues(lines)
}

function addCues(lines: Line[]) {
  if (!video) return
  track ??= video.addTextTrack('subtitles')
  track.mode = 'showing'
  for (const { from, to, text } of lines) {
    const cue = Object.assign(new VTTCue(from + delay, to + delay, text), { from, to })
    cues.push(cue)
    track.addCue(cue)
  }
  place()
}

function dropCues() {
  for (const c of cues) track?.removeCue(c)
  cues = []
}

function dropSubtitle() {
  dropCues()
  external = ''
  if (track) track.mode = 'disabled'
}

const LINES_ABOVE_CONTROLS = 4

// Browsers place subtitles by whole lines, from the bottom, and above the controls while they are shown.
// shortcut: HLS lines that arrive while the controls are open stay at the bottom, listen for them if it gets in the way
function place() {
  const margin = Math.max(Math.round(looks.position / (NORMAL_SIZE * looks.size)), lifted ? LINES_ABOVE_CONTROLS : 0)
  for (const texts of video?.textTracks ?? [])
    if (texts.mode === 'showing') for (const c of (texts.cues ?? []) as Iterable<VTTCue>) c.line = -(c.text.split('\n').length + margin)
}
