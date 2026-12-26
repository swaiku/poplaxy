/// <reference types="svelte" />
/// <reference types="vite/client" />
import type { Activity } from '$lib/player/presence'
import type { Media } from '$lib/player/media'
import type { Commands, MediaAction, PlayerState } from '$lib/types'

type Send = <C extends keyof Commands>(command: C, value: Commands[C]) => void

declare global {
  interface Window {
    /** Bridge of the Android TV app (MainActivity.kt). Only used by $lib/platform. */
    android?: {
      player(command: string, json: string): void
      phone(): string
      trailer(id: string): void
      open(app: string, page: string): void
    }
    /** Bridge of the Linux app (main.rs). Only used by $lib/platform. */
    linux?: {
      player: Send
      window(action: 'drag' | 'titlebar' | 'fullscreen' | 'idle' | 'awake'): void
      trailer(id: string): void
      open(url: string): void
      discord(activity: Activity | null): void
      media(media: Media | null): void
    }
    /** Called by the native engines with pieces of player state. */
    __player(patch: Partial<PlayerState>): void
    /** Called by mpris.rs, for the media controls of the desktop. Only there during playback. */
    __media?(action: MediaAction, value: number): void
    /** Called by PhoneServer.kt, answers with the current settings. */
    settings?(name: string, ...args: unknown[]): unknown
    /** Back button of the Android remote. */
    back?(): boolean
  }
}
