// Gateway of the web version: ffmpeg converts on the fly what the browser cannot read (container, sound, picture).
// Plugged into Vite's servers (`bun run dev` and `bun run web`). Without it, the web player only has the browser's formats.
import { spawn } from 'node:child_process'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Readable } from 'node:stream'
import type { Plugin, PreviewServer, ViteDevServer } from 'vite'
import type { ConvertRequest, MediaInfo, MediaSourceRequest, TrackInfo } from '../src/lib/types'

interface ProbedStream {
  index: number
  codec_type: string
  codec_name: string
  profile: string
  level: number
  pix_fmt?: string
  color_transfer?: string
  disposition?: { attached_pic?: number }
  tags?: { language?: string; title?: string }
}

interface Probed {
  streams: ProbedStream[]
  format: { duration?: string; format_name: string }
  chapters: { start_time: string; tags?: { title?: string } }[]
}

const TEXT_SUBTITLES = ['subrip', 'ass', 'ssa', 'mov_text', 'webvtt', 'text']
const HDR = ['smpte2084', 'arib-std-b67']

/** Input shared by ffprobe and ffmpeg. The addresses come from addons: never a local file. */
export function input({ url, headers = {} }: MediaSourceRequest) {
  if (!/^https?:\/\//i.test(url)) throw new Error('invalid address')
  const lines = Object.entries(headers).map(([name, value]) => `${name}: ${value}`)
  if (lines.some((l) => /[\r\n]/.test(l))) throw new Error('invalid header')
  return [
    ...['-protocol_whitelist', 'http,https,tcp,tls,crypto,data', '-rw_timeout', '20000000'],
    ...['-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5'],
    ...(lines.length ? ['-headers', lines.map((l) => `${l}\r\n`).join('')] : []),
    ...['-i', url],
  ]
}

const run = (args: string[]) =>
  new Promise<string>((resolve, reject) => {
    const child = spawn('ffprobe', ['-v', 'error', ...args], { stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.on('error', reject)
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error('unreadable source'))))
  })

async function probe(request: MediaSourceRequest): Promise<MediaInfo> {
  const { streams, format, chapters }: Probed = JSON.parse(
    await run([...input(request), '-of', 'json', '-show_streams', '-show_format', '-show_chapters']),
  )
  const of = (type: string) => streams.filter((s) => s.codec_type === type && !s.disposition?.attached_pic)
  const track = (s: ProbedStream): TrackInfo => ({
    index: s.index,
    codec: s.codec_name,
    lang: s.tags?.language ?? '',
    title: s.tags?.title ?? '',
  })
  const [v] = of('video')
  return {
    dur: Number(format.duration) || 0,
    format: format.format_name,
    video: v && {
      index: v.index,
      codec: v.codec_name,
      profile: v.profile,
      level: v.level,
      pixels: v.pix_fmt,
      hdr: HDR.includes(v.color_transfer ?? ''),
    },
    audio: of('audio').map(track),
    subs: of('subtitle')
      .filter((s) => TEXT_SUBTITLES.includes(s.codec_name))
      .map(track),
    chapters: chapters.map((c) => ({ time: Number(c.start_time), title: c.tags?.title ?? '' })),
  }
}

const SCALE = "scale=-2:'min(1080,ih)'"
const TONEMAP = 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv'

// shortcut: the picture is re-encoded by the processor, use h264_vaapi or nvenc if a machine cannot keep up in 4K
const ENCODE = [
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-crf',
  '21',
  '-maxrate',
  '12M',
  '-bufsize',
  '24M',
  '-profile:v',
  'high',
  '-level',
  '4.2',
  '-g',
  '48',
]

/** Fragmented MP4 on the standard output, chosen subtitles as WebVTT on descriptor 3. The timestamps are those of the movie. */
export function convert(request: ConvertRequest) {
  const { start = 0, video, copy, hdr, audio, sub } = request
  for (const n of [start, video, audio, sub]) if (n != null && !(Number.isFinite(n) && n >= 0)) throw new Error('invalid request')
  return [
    ...['-nostdin', '-v', 'error', ...(copy ? [] : ['-hwaccel', 'auto']), '-copyts', '-ss', String(start), ...input(request)],
    ...[
      '-map',
      `0:${video}`,
      ...(copy
        ? ['-c:v', 'copy', ...(copy === 'hevc' ? ['-tag:v', 'hvc1'] : [])]
        : ['-vf', [SCALE, hdr && TONEMAP, 'format=yuv420p'].filter(Boolean).join(','), ...ENCODE]),
    ],
    ...(audio == null ? [] : ['-map', `0:${audio}`, '-c:a', 'aac', '-b:a', '256k', '-ac', '2', '-ar', '48000', '-af', 'aresample=async=1']),
    // frag_discont keeps the real time in each fragment: position, subtitles and chapters stay exact.
    // negative_cts_offsets keeps the picture from lagging behind the sound (B-frames).
    ...[
      '-map_chapters',
      '-1',
      '-avoid_negative_ts',
      'disabled',
      '-max_muxing_queue_size',
      '4096',
      '-f',
      'mp4',
      '-movflags',
      'frag_keyframe+empty_moov+default_base_moof+frag_discont+negative_cts_offsets',
      '-frag_duration',
      '1000000',
      'pipe:1',
    ],
    ...(sub == null ? [] : ['-map', `0:${sub}`, '-c:s', 'webvtt', '-flush_packets', '1', '-f', 'webvtt', 'pipe:3']),
  ]
}

// Video and subtitles share the response: [0 or 1][length on 4 bytes][data].
function stream(request: ConvertRequest, res: ServerResponse) {
  const child = spawn('ffmpeg', convert(request), { stdio: ['ignore', 'pipe', 'ignore', 'pipe'] })
  const outputs = [child.stdout, child.stdio[3]] as Readable[]
  outputs.forEach((output, kind) =>
    output.on('data', (data: Buffer) => {
      const head = Buffer.alloc(5)
      head[0] = kind
      head.writeUInt32BE(data.length, 1)
      res.write(head)
      if (!res.write(data)) outputs.forEach((o) => o.pause()) // the browser has enough in advance: ffmpeg waits
    }),
  )
  res.on('drain', () => outputs.forEach((o) => o.resume()))
  res.on('close', () => child.kill('SIGKILL'))
  child.on('error', () => res.end())
  child.on('close', () => res.end())
}

async function body(req: IncomingMessage) {
  let text = ''
  for await (const chunk of req) if ((text += chunk).length > 65536) throw new Error('request too long')
  return JSON.parse(text)
}

async function handle(req: IncomingMessage, res: ServerResponse, next: () => void): Promise<unknown> {
  const action = req.url?.match(/^\/_media\/(\w+)$/)?.[1]
  if (!action) return next()
  // Another site cannot send JSON here without a CORS permission, which this server does not give.
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return res.writeHead(403).end()
  try {
    const request = await body(req)
    if (action === 'ping') {
      await run(['-version'])
      return res.writeHead(204).end()
    }
    if (action === 'stream') return stream(request, res)
    if (action !== 'probe') return res.writeHead(404).end()
    const info = JSON.stringify(await probe(request))
    res.writeHead(200, { 'content-type': 'application/json' }).end(info)
  } catch (e) {
    if (!res.headersSent) res.writeHead(502)
    res.end(e instanceof Error ? e.message : '')
  }
}

const use = (server: ViteDevServer | PreviewServer) => void server.middlewares.use(handle)
export const media = (): Plugin => ({ name: 'seance-media', configureServer: use, configurePreviewServer: use })
