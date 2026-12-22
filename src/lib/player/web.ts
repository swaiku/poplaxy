// Browser engine, used outside the apps: the same commands and pieces of state as mpv and Media3, on a <video> element.
import type Hls from 'hls.js'
import type { Commands, LoadRequest, MediaInfo, PlayerState, Track, TrackId } from '$lib/types'
import { hasGateway, isDirect, probe, remux, type Flow, type ProbedVideo } from './remux'
import { isHls } from './streams'

interface Line {
  from: number
  to: number
  text: string
}
type Cue = VTTCue & Pick<Line, 'from' | 'to'>

let stage: HTMLElement | undefined
let video: HTMLVideoElement | undefined
let hls: Hls | undefined
// Content of the file and converted stream, when the gateway answers.
let info: MediaInfo | undefined
let flow: Flow | undefined
let delay = 0
// Subtitles from an addon, and their address.
let track: TextTrack | undefined
let cues: Cue[] = []
let external = ''
let lifted = false
let style: HTMLStyleElement | undefined

// Black outline as in mpv, without a box: browsers only offer shadows for that.
const OUTLINE = [0, 45, 90, 135, 180, 225, 270, 315]
  .map((a) => `${(Math.cos((a * Math.PI) / 180) * 0.05).toFixed(3)}em ${(Math.sin((a * Math.PI) / 180) * 0.05).toFixed(3)}em 0.02em #000`)
  .join(', ')

const emit = (patch: Partial<PlayerState>) => window.__player(patch)
const UNREADABLE = 'the source is unreachable or in a format the browser cannot read, try another one'

const commands: { [C in keyof Commands]: (value: Commands[C]) => unknown } = {
  load,
  stop,
  pause: (paused) => (paused ? video?.pause() : play()),
  seek(at) {
    if (flow) flow.seek(at)
    else if (video) video.currentTime = at
  },
  volume(value) {
    if (video) video.volume = value / 100
  },
  aspect: imageFormat,
  audio(id) {
    if (hls) hls.audioTrack = Number(id)
    else if (flow && video) {
      flow.audio = Number(id)
      flow.open(video.currentTime)
      tracks()
    }
  },
  sub(id) {
    dropSubtitle()
    if (hls) hls.subtitleTrack = id === null ? -1 : Number(id)
    if (flow && video && id !== null) {
      flow.sub = id
      flow.open(video.currentTime)
    }
    tracks()
  },
  addsub: ({ url }) => addSubtitle(url),
  subdelay(value) {
    delay = value
    for (const c of cues) [c.startTime, c.endTime] = [c.from + delay, c.to + delay]
  },
  subsize(value) {
    style ??= document.head.appendChild(document.createElement('style'))
    style.textContent = `video::cue {
      font: 600 ${value * 100}% 'Inter Variable', sans-serif;
      color: #fff;
      background: transparent;
      text-shadow: ${OUTLINE}, 0 0.08em 0.3em rgb(0 0 0 / 0.7);
    }`
  },
  lift(value) {
    lifted = value
    place()
  },
}

// These also make sense before a video is open.
const ALWAYS: (keyof Commands)[] = ['load', 'subsize', 'lift']

export function handle<C extends keyof Commands>(command: C, value: Commands[C]) {
  if (video || ALWAYS.includes(command)) commands[command](value)
}

async function load({ url, start, volume, headers }: LoadRequest) {
  stop()
  delay = 0
  stage = document.createElement('div')
  stage.className = 'fixed inset-0 grid place-items-center bg-black'
  const el = (video = stage.appendChild(document.createElement('video')))
  el.className = 'size-full'
  el.playsInline = true
  el.volume = volume / 100
  document.body.prepend(stage) // below the interface, which is transparent during playback

  const on = (names: string, patch: () => Partial<PlayerState>) =>
    names.split(' ').forEach((n) => el.addEventListener(n, () => el === video && emit(patch())))
  on('timeupdate', () => ({ pos: el.currentTime }))
  on('durationchange', () => ({ dur: Number.isFinite(el.duration) ? el.duration : 0 }))
  on('play pause', () => ({ paused: el.paused }))
  on('waiting seeking seeked canplay playing', () => ({ buffering: el.seeking || el.readyState < 3 }))
  on('ended seeking', () => ({ ended: el.ended }))
  el.addEventListener('error', () => el === video && failed())
  el.addEventListener('loadedmetadata', () => el === video && tracks())

  // Last resort: the gateway, unless it is the one that failed.
  const source = { url, headers }
  async function failed() {
    if (flow) return emit({ error: UNREADABLE })
    const at = el.currentTime || start
    const found = (await hasGateway()) ? (info ?? (await probe(source))) : null
    if (el !== video || flow) return
    if (!hasVideo(found)) return emit({ error: UNREADABLE })
    hls?.destroy()
    hls = undefined
    convert(found, at)
  }
  function convert(found: ProbedVideo, at: number) {
    info = found
    const opened = remux(el, source, found, {
      onopen: () => opened.sub !== null && dropCues(), // its lines will be sent again
      onlines: (text) => el === video && addCues(parseSubtitles(text)),
      onfail: () => el === video && emit({ error: UNREADABLE }),
    })
    flow = opened
    opened.start(at)
    emit({ chapters: found.chapters })
    play()
  }

  const custom = Object.keys(headers).length > 0 // a browser cannot send these headers itself
  if ((custom || !isHls(url)) && (await hasGateway())) {
    const found = await probe(source)
    if (el !== video) return
    if (hasVideo(found) && (custom || !isDirect(found))) return convert(found, start)
    if (found) emit({ chapters: found.chapters })
  }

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

const hasVideo = (found: MediaInfo | null): found is ProbedVideo => !!found?.video

// When the browser refuses to play by itself, the interface shows the "Play" button.
const play = () => video?.play().catch((e: Error) => e.name === 'NotAllowedError' && emit({ paused: true }))

function stop() {
  dropSubtitle()
  hls?.destroy()
  flow?.stop()
  const old = video
  hls = video = track = info = flow = undefined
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
  const audio = flow ? list('audio', info?.audio, flow.audio) : list('audio', hls?.audioTracks, hls?.audioTrack)
  emit({
    tracks: [
      // A plain file says nothing about its tracks: a single one, without a name.
      ...(audio.length ? audio : [named(0, 'audio', true)]),
      ...list('sub', hls?.subtitleTracks, hls?.subtitleTrack),
      ...(flow ? (info?.subs ?? []) : []).map((s) => ({ ...named(s.index, 'sub', s.index === flow?.sub), lang: s.lang, title: s.title })),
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
  if (flow) flow.sub = null
  if (track) track.mode = 'disabled'
}

// One line of margin at the bottom, and above the controls while they are shown.
// shortcut: HLS lines that arrive while the controls are open stay at the bottom, listen for them if it gets in the way
function place() {
  for (const texts of video?.textTracks ?? [])
    if (texts.mode === 'showing')
      for (const c of (texts.cues ?? []) as Iterable<VTTCue>) c.line = -(c.text.split('\n').length + (lifted ? 4 : 1))
}
