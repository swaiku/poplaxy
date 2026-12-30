// The only file that knows which app the interface runs in: the rest of the code asks what the platform can do.
import type { Media } from './player/media'
import type { Activity } from './player/presence'
import type { Commands, Stream } from './types'

/** Code of the TV when this page was opened on a phone from its QR code. The page then only edits the TV's settings. */
export const phone = new URLSearchParams(location.hash.slice(1)).get('tv')

// Some Android browsers add their own `window.android`: a phone would take itself for the TV.
const android = phone ? undefined : window.android
const linux = window.linux
// The same Android app runs on TVs, phones and tablets.
const touch = !!android?.touch()
const tv = !!android && !touch

export const platform = {
  /** Held in the hand: the menu is at the bottom, and nothing waits for a selection to stop on it. */
  touch,
  /** TV chip: fewer animations, lighter pictures, rows loaded one at a time. */
  slow: tv,
  /** Pages slide into one another; otherwise they just fade in. The TV chip needs half a second to capture two pages,
   *  and WebKitGTK drops frames, lets the dark show through and sometimes draws the page 80 px too low at the end. */
  pageTransitions: !tv && !linux,
  /** Watched from a couch: everything grows with the screen, and the rows snap into place. On Linux, with `--tv`. */
  couch: tv || new URLSearchParams(location.search).has('couch'),
  /** There is a mouse, a keyboard or a finger, not just a remote. */
  pointer: !tv,
  /** The app sets the volume; otherwise the buttons of the device do it. */
  volume: !android,
  fullscreen: !android,
  /** The sound goes on when the app is hidden; otherwise the home button pauses it. */
  background: !tv,
  /** The engine lets the surround sound and the hardware decoding be turned off. */
  engineOptions: !!linux,
  /** A native engine plays every format; otherwise the browser does what it can. */
  nativePlayer: !!(android ?? linux),
  /** The settings can be edited from a phone, and web pages cannot be opened here. */
  phoneSetup: tv,
  /** It can play on a TV that has this app. */
  castTo: touch,
  /** A file can be saved and opened. */
  files: !android,
  /** What the page keeps stays out of reach of other sites: it can hold the access to an account. In a browser, only to develop. */
  accounts: !phone && (!!(android ?? linux) || import.meta.env.DEV),
  /** The app can tell the Discord of this computer what is being watched. */
  discord: !!linux,
  /** Native components this app comes with, for the About screen. A phone shows those of its TV. */
  components: linux ? ('linux' as const) : android || phone ? ('android' as const) : undefined,
  /** The app can install its new version; otherwise the person, or their software center, does it. */
  selfUpdate: !!(android ?? linux)?.update,
  /** The page draws the title bar, and the top right corner holds the window buttons. */
  titleBar: !!linux,
}

/** Sends a command to the native engine; false when there is none. */
export function sendNative<C extends keyof Commands>(command: C, value: Commands[C]) {
  if (linux) linux.player(command, value)
  else if (android) android.player(command, JSON.stringify(value))
  return platform.nativePlayer
}

/** `titlebar`: what a double click on a title bar does on this desktop. */
type WindowAction = 'drag' | 'titlebar' | 'fullscreen' | 'idle' | 'awake'
/** Acts on the window of the desktop app; does nothing elsewhere. */
export const windowAction = (action: WindowAction) => linux?.window(action)

/** A phone turns on its side and hides its bars for a video; does nothing elsewhere. */
export const cinema = (on: boolean) => touch && android?.cinema(on)

/** Height of the picture this screen can show, in pixels. Android TV draws the page in 1080p even on a 4K TV: the app asks the system.
 *  A phone held upright is higher than a movie on it will ever be. */
export const screenHeight = () => (tv ? android!.screenHeight() : Math.round(Math.min(screen.width, screen.height) * devicePixelRatio))

/** Brightness of the screen during a movie, from 0 to 1. Only where `platform.touch` is true. */
export const brightness = () => android?.brightness() ?? 1
export const setBrightness = (level: number) => android?.brighten(level)

/** The page goes under the bars of the system: app.css keeps things clear of them. */
if (touch) {
  window.__safe = (sides) =>
    ['top', 'right', 'bottom', 'left'].forEach((side, i) => document.documentElement.style.setProperty(`--safe-${side}`, `${sides[i]}px`))
  window.__safe(JSON.parse(android!.safe()))
}

/** `active`: the current state, for windows that do not tell. Returns the new one, or nothing when the page gets a `fullscreenchange`. */
export function toggleFullscreen(active: boolean) {
  if (linux) {
    linux.window('fullscreen')
    return !active
  }
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen?.().catch(() => {})
}

/** In the YouTube app on Android, in the browser elsewhere. */
export function openTrailer(id: string) {
  const native = android ?? linux
  if (native) native.trailer(id)
  else window.open(`https://www.youtube.com/watch?v=${id}`, '_blank', 'noopener')
}

/** Opens a link in the browser of the system; false when the page can do it itself. */
function openLink(url: string) {
  if (touch) android?.open(url, url)
  else linux?.open(url)
  return touch || !!linux
}

/** For a click on a link: the browser follows it by itself where the app does not. */
export function followLink(e: MouseEvent & { currentTarget: HTMLAnchorElement }) {
  if (openLink(e.currentTarget.href)) e.preventDefault()
}

/** Opens a title on a streaming platform: in its app on Android, in the browser elsewhere. */
export function openPlatform({ externalUrl = '', androidTvUrl }: Stream) {
  if (tv) android?.open(androidTvUrl ?? externalUrl, externalUrl)
  else if (!openLink(externalUrl)) window.open(externalUrl, '_blank', 'noopener')
}

/** Shows an activity on the Discord profile, or none. */
export const showOnDiscord = (activity: Activity | null) => linux?.discord(activity)

/** Shows what plays in the media controls of the system, or removes them. */
export const showMedia = (media: Media | null) => (touch ? android?.media(JSON.stringify(media)) : linux?.media(media))

/** Installs the latest version, and tells how it goes through `window.__update`. Android then closes the app by itself. */
export function installLatest() {
  if (linux) linux.update?.('install')
  else android?.update()
}

/** Saves a text where the person chooses; `onend` tells whether it worked, where that is known, and is not called when they change their mind. */
export function saveFile(name: string, text: string, onend: (saved: boolean) => void) {
  if (linux) {
    window.__saved = onend
    return linux.save(name, text)
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000) // iOS reads it after asking where to put it
}

/** Closes the app and opens the version that was just installed. */
export const restartUpdated = () => linux?.update?.('restart')

/** Whether phones can open the settings, until the app is closed. */
export const letPhones = (on: boolean) => android?.letPhones(on)
/** Address to open on a phone: empty without a local network, nothing while phones are not let in. */
export const phoneAddress = () => android?.phone() ?? undefined

/** On a TV: whether phones can play on it. */
export const letCasts = (on: boolean) => tv && android?.letCasts(on)
/** On a phone: looks for the TVs, given to `window.__tvs`. */
export const findTvs = (on: boolean) => touch && android?.findTvs(on)
/** Connects to a TV, whose answers go to `window.__cast`, or to none. */
export const castTo = (address: string) => touch && android?.castTo(address)
/** Opens this app on an Android TV where it is closed, or gives up when empty. It tells how it goes through `window.__opened`. */
export const openTv = (host: string) => touch && android?.openTv(host)
/** What that TV shows the first time. */
export const tvCode = (code: string) => android?.tvCode(code)
export const castSources = (id: number, url: string) => android?.castSources(id, url)
export const cast = <C extends keyof Commands>(command: C, value: Commands[C]) => android?.cast(command, JSON.stringify(value))
