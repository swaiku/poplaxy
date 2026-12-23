import { app } from '$lib/state/app.svelte'
import type { Subtitle, TrackId } from '$lib/types'
import { langCode, player, send } from './engine.svelte'
import { subtitleToShow } from './subtitles'
import { audioToSelect } from './tracks'

const spoken = (lang: string) => langCode(lang) || lang

/** Keeps the audio and the subtitles in the languages of the settings, until others are chosen during playback. */
export function followLanguages(externals: () => Subtitle[]) {
  // Languages chosen during this playback: they go before the lists of the settings, without changing them, and stay
  // for the next episodes.
  let audio: string | null = null
  let subtitles: string | null = null
  let byHand = false // subtitles chosen in the panel for this video
  let asked: TrackId | null | undefined // last subtitles asked to the engine, which only confirms them later

  const wantedAudio = () => audioToSelect(player.tracks, audio ? [audio, ...app.prefs.audio] : app.prefs.audio, spoken)

  // Runs again whenever the tracks change, because Media3 forgets its choice when subtitles from an addon make it open
  // the video again.
  $effect(() => {
    const track = wantedAudio()
    if (track) send('audio', track.id)
  })

  $effect(() => {
    if (byHand || !player.tracks.length) return
    const heard = wantedAudio() ?? player.tracks.find((x) => x.type === 'audio' && x.selected)
    const { subMode, subs } = app.prefs
    const found = subtitleToShow(player.tracks, externals(), {
      mode: subtitles === 'no' ? 'never' : subtitles ? 'always' : subMode,
      languages: subtitles ? [subtitles, ...subs] : subs,
      spoken: spoken(heard?.lang ?? ''),
      codeOf: spoken,
    })
    const key = found && ('id' in found ? found.id : found.url)
    if (key === asked) return
    asked = key
    if (found && 'url' in found) send('addsub', { url: found.url, lang: found.lang })
    else send('sub', key)
  })

  return {
    chooseAudio(code: string) {
      audio = code
    },
    chooseSubtitles(code: string) {
      subtitles = code || null
      byHand = true
    },
    /** Another video starts. */
    reset() {
      byHand = false
      asked = undefined
    },
  }
}
