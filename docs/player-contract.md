# Player contract

The interface never plays a video itself. It sends commands to an engine and shows the state the engine sends back. There are three engines behind the same contract:

| Engine | Used by | Code |
| --- | --- | --- |
| mpv | Linux app | `linux/src/player.rs` (commands), `linux/src/mpv.rs` (state) |
| Media3 | Android app: TV, phone, tablet | `android/app/src/main/java/ch/jrmy/poplaxy/NativePlayer.kt` |
| `<video>` and hls.js | Browser | `src/lib/player/web.ts` |

A phone can also send these commands to the Media3 of a TV: `sendTo` in `engine.svelte.ts` gives them to `cast.svelte.ts` instead. They cross the network, so `src/lib/player/cast.ts` lists those that may, and checks their values. `volume` and `lift` stay out: they are up to the TV.

The types live in `src/lib/types.ts` (`Commands`, `PlayerState`, `Track`). `src/lib/player/engine.svelte.ts` picks the engine.

## Commands: interface to engine

`send(command, value)`

| Command | Value | Notes |
| --- | --- | --- |
| `load` | `{ url, title, start, volume, headers, levels }` | Replaces the current video. `start` is in seconds; at 0, a live stream starts from the present. `levels`: true to get `level` |
| `stop` | `null` | Frees the video and the network |
| `pause` | `boolean` | |
| `seek` | seconds | |
| `volume` | 0 to 100 | Never sent on Android: the remote or the buttons of the device set it |
| `audio` | track id | |
| `sub` | track id, or `null` for none | |
| `addsub` | `{ url, lang }` | Loads a subtitle file and selects it |
| `subdelay` | seconds | Not available with Media3. No control uses it for now |
| `substyle` | `SubtitleStyle` | Size, position, colors, edge. Sent after each `load` |
| `aspect` | `fit`, `fill`, `stretch`, `16:9`, `4:3` or `2.39:1` | `fill` crops, the ones after it distort. On Android it also pushes the black bars that are part of the picture out of the screen (`Bars.kt`), by the same amount until the end. On TVs whose video chip ignores the crop of Android, H.265 in HDR is cut by the decoder (`HevcCrop.kt`), and the rest by the graphics chip (`CropView.kt`), without HDR. Both only look for those bars once |
| `surround`, `hwdec` | `boolean` | Only mpv (`platform.engineOptions`). Sent before each `load` |
| `lift` | `boolean` | Moves the subtitles above the controls |

## State: engine to interface

`window.__player(patch)` takes any part of:

| Field | Value | Notes |
| --- | --- | --- |
| `pos`, `dur` | seconds | About 4 times per second is enough. `dur` is 0 while unknown |
| `loaded` | seconds | Where what is already downloaded ends. Not needed for a radio |
| `seekable` | `boolean` | False when the source can only be played from its beginning. Only sent by Media3, true otherwise |
| `paused`, `buffering`, `ended` | `boolean` | |
| `tracks` | `{ id, type, lang, title, selected, forced, codec, external }[]` | `forced`: only the lines a dub needs. `external` is the address of an added subtitle file, otherwise empty |
| `chapters` | `{ title, time }[]` | |
| `song` | text | What a radio says it is playing (ICY), often `Artist - Title`. Never in a browser, which cannot read it |
| `level` | dB, 0 at most | How loud the sound is, 5 to 10 times per second, when `load` asked for it. Never in a browser, which cannot read the sound of another site |
| `error` | English sentence | Ends playback. Add its translation to `src/lib/i18n/fr.ts` |

## Adding a command

1. Add it to `Commands` in `src/lib/types.ts`. The type checker then points at `web.ts`.
2. Handle it in `src/lib/player/web.ts`, in `command` of `linux/src/player.rs` and in `NativePlayer.kt`. The native engines ignore commands they do not know, and nothing checks them for you.
3. If an engine cannot do it, add a capability to `src/lib/platform.ts` and hide the control where it is false.
4. If it makes sense on a TV that a phone plays on, add its check to `src/lib/player/cast.ts`, with a hostile value in its test.
5. Add a line to the table above.

## Platform differences

`src/lib/platform.ts` is the only file that touches `window.android` and `window.linux`. Everything else asks for a capability (`platform.volume`, `platform.slow`…), so supporting another platform starts there.
