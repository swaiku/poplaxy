<script lang="ts">
  // Follows the radio on every page, for as long as one is open. What shows it is in the menu (NowPlaying.svelte).
  import { followDesktop } from '$lib/player/desktop.svelte'
  import { tellDiscordRadio } from '$lib/player/discord.svelte'
  import { radioPlaying } from '$lib/player/media'
  import { app } from '$lib/state/app.svelte'
  import { followRadio, radio } from '$lib/state/listening.svelte'
  import { GUEST } from '$lib/utils/profiles'
  import Ambient from './Ambient.svelte'
  import Small from './Small.svelte'

  const station = $derived(radio.station!)

  followRadio()
  tellDiscordRadio(
    () => station,
    () => radio.song,
    () => radio.on,
    () => radio.since,
  )
  followDesktop(() => radioPlaying(station, radio.song, radio.on, radio.several, app.profile === GUEST), {
    play: radio.start,
    pause: radio.stop,
    toggle: radio.toggle,
    stop: radio.close,
    next: () => radio.zap(1),
    previous: () => radio.zap(-1),
  })

  const KEYS: Record<string, () => void> = {
    ...{ MediaPlayPause: radio.toggle, MediaPlay: radio.start, MediaPause: radio.stop, MediaStop: radio.stop },
    ...{ MediaTrackNext: () => radio.zap(1), MediaTrackPrevious: () => radio.zap(-1) },
  }
  function key(e: KeyboardEvent) {
    if (!KEYS[e.key]) return
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) KEYS[e.key]()
  }
</script>

<svelte:window onkeydowncapture={key} />

<Ambient />
{#if radio.small}<Small />{/if}
