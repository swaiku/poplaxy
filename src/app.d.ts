/// <reference types="svelte" />
/// <reference types="vite/client" />
import type { Activity } from '$lib/player/presence'
import type { CastAnswer, Tv } from '$lib/player/cast'
import type { Media } from '$lib/player/media'
import type { Commands, MediaAction, PlayerState, UpdateStep } from '$lib/types'

type Send = <C extends keyof Commands>(command: C, value: Commands[C]) => void

declare global {
  interface Window {
    /** Bridge of the Android app (MainActivity.kt). Only used by $lib/platform. */
    android?: {
      /** On a phone or a tablet rather than a TV. */
      touch(): boolean
      /** Of the picture the TV gets, in pixels: more than that of the page on a 4K TV. */
      screenHeight(): number
      cinema(on: boolean): void
      safe(): string
      brightness(): number
      brighten(level: number): void
      player(command: string, json: string): void
      media(json: string): void
      letPhones(on: boolean): void
      phone(): string | null
      letCasts(on: boolean): void
      findTvs(on: boolean): void
      castTo(address: string): void
      cast(command: string, json: string): void
      openTv(host: string): void
      tvCode(code: string): void
      castSources(id: number, url: string): void
      trailer(id: string): void
      open(app: string, page: string): void
      update(): void
    }
    /** Bridge of the Linux app (main.rs). Only used by $lib/platform. */
    linux?: {
      player: Send
      window(action: 'drag' | 'titlebar' | 'fullscreen' | 'idle' | 'awake'): void
      trailer(id: string): void
      open(url: string): void
      discord(activity: Activity | null): void
      media(media: Media | null): void
      save(name: string, text: string): void
      /** Only in the Flatpak. */
      update?(action: 'install' | 'restart'): void
    }
    /** Called by the native engines with pieces of player state. */
    __player(patch: Partial<PlayerState>): void
    /** Called by Updater.kt and update.rs while a new version is installed. */
    __update?(step: UpdateStep, percent: number): void
    /** Called by web.rs once the file of `save` is written, or could not be. */
    __saved?(saved: boolean): void
    /** Called by mpris.rs and MediaControls.kt, for the media controls of the system. Only there during playback. */
    __media?(action: MediaAction, value: number): void
    /** Called by MainActivity.kt when the app shrinks to the small window of what plays, or comes back from it. */
    __small?(small: boolean): void
    /** Called by MainActivity.kt when the bars of the system come, go or move. */
    __safe?(sides: number[]): void
    /** Called by PhoneServer.kt, answers with the current settings. */
    settings?(name: string, ...args: unknown[]): unknown
    /** On a TV: called by CastReceiver.kt with what a phone asks. */
    cast?(code: string, name: string, command: string, value: unknown): CastAnswer<PlayerState>
    /** On a phone: called by CastSearch with the TVs it finds. */
    __tvs?(tvs: Tv[]): void
    /** On a phone: called by TvRemote, how opening Poplaxy on a TV goes. */
    __opened?(step: 'code' | 'wrong' | 'opened' | 'silent'): void
    /** On a phone: called by CastSender with what the TV answers, or nothing when it does not. */
    __cast?(answer: CastAnswer | null): void
    /** On a phone: called by CastSender with the sources the TV got from an addon, or nothing. */
    __sources?(id: number, answer: unknown): void
    /** Back button of the Android remote. */
    back?(): boolean
  }
}
