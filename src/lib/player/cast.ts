// What a phone may ask a TV. It comes from the network: only what the player understands goes through, and nothing it could trip on.
import type { Commands, LoadRequest, PlayerState, SubtitleStyle } from '$lib/types'
import { isHttp } from '$lib/utils/http'

/** What the TV answers. Only `playing` comes with the state of the player. */
export type CastStatus = 'asking' | 'refused' | 'busy' | 'ready' | 'playing'
export interface CastAnswer<S = Partial<PlayerState>> {
  status: CastStatus
  state?: S
  /** Height of its picture, to choose the sources. */
  screen?: number
}

export interface Tv {
  name: string
  /** Where Poplaxy answers; missing when it is closed. */
  address?: string
  /** Where it can be opened, on an Android TV. */
  host?: string
}

/** Undefined when it must not reach the player. */
type Check<T> = (value: unknown) => T | undefined
const when =
  <T>(ok: (value: unknown) => boolean): Check<T> =>
  (value) =>
    ok(value) ? (value as T) : undefined

const LONGEST_TITLE = 200
const TRACK = /^\d{1,4}:\d{1,4}$/ // of Media3: group and track
const COLOR = /^#[0-9a-f]{6}$/i
const FORMATS: unknown[] = ['fit', 'fill', 'stretch', '16:9', '4:3', '2.39:1']
const EDGES: unknown[] = ['outline', 'shadow', 'none']

const isNumber = (value: unknown, most = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === 'number' && value >= 0 && value <= most
const fields = (value: unknown) => (value ?? {}) as Record<string, unknown>
const isTrack = (id: unknown) => typeof id === 'string' && TRACK.test(id)
const isLink = (url: unknown): url is string => typeof url === 'string' && isHttp(url)

function load(sent: unknown): LoadRequest | undefined {
  const value = fields(sent)
  if (!isLink(value.url) || !isNumber(value.start)) return
  const headers = Object.entries(value.headers ?? {}).filter((x): x is [string, string] => typeof x[1] === 'string')
  const title = String(value.title ?? '').slice(0, LONGEST_TITLE)
  return { url: value.url, title, start: value.start, volume: 100, headers: Object.fromEntries(headers) }
}

const isColor = (color: unknown) => typeof color === 'string' && COLOR.test(color)
const isStyle = (s: Partial<Record<keyof SubtitleStyle, unknown>>) =>
  isNumber(s.size, 10) &&
  isNumber(s.position, 100) &&
  isNumber(s.opacity, 100) &&
  [s.color, s.edgeColor, s.background].every(isColor) &&
  EDGES.includes(s.edge) &&
  typeof s.bold === 'boolean' &&
  typeof s.original === 'boolean'

// The volume is that of the TV, and the controls that lift the subtitles are its own.
const CHECKS: { [C in keyof Commands]?: Check<Commands[C]> } = {
  load,
  pause: when((x) => typeof x === 'boolean'),
  seek: when((x) => isNumber(x)),
  audio: when(isTrack),
  sub: when((x) => x === null || isTrack(x)),
  addsub: when((x) => isLink(fields(x).url) && typeof fields(x).lang === 'string'),
  aspect: when((x) => FORMATS.includes(x)),
  substyle: when((x) => isStyle(fields(x))),
}

export const isCastable = (command: string): command is keyof Commands => Object.hasOwn(CHECKS, command)

/** Gives `send` a command that is safe, and drops the others. */
export function relay(command: string, value: unknown, send: <C extends keyof Commands>(command: C, value: Commands[C]) => void) {
  if (!isCastable(command)) return
  const checked = CHECKS[command]!(value)
  if (checked !== undefined) send(command, checked)
}
