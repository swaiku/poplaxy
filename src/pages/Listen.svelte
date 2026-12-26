<script lang="ts">
  // A radio station being played. Live has no position: instead of a pause, it stops, and starts again from the present.
  import { Heart, Maximize, Minimize, Music, SkipBack, SkipForward } from '@lucide/svelte'
  import { onMount, untrack } from 'svelte'
  import Bar from '$lib/components/player/Bar.svelte'
  import Volume from '$lib/components/player/Volume.svelte'
  import StationLogo from '$lib/components/radio/StationLogo.svelte'
  import { t } from '$lib/i18n'
  import { countryName } from '$lib/i18n/format'
  import { platform, toggleFullscreen } from '$lib/platform'
  import { player, send } from '$lib/player/engine.svelte'
  import { followDesktop } from '$lib/player/desktop.svelte'
  import { tellDiscordRadio } from '$lib/player/discord.svelte'
  import { radioPlaying } from '$lib/player/media'
  import { GUEST } from '$lib/utils/profiles'
  import { app, setPref, toast } from '$lib/state/app.svelte'
  import { back, closeFirst } from '$lib/state/navigation'
  import { countPlay, isFavorite, toggleFavorite } from '$lib/state/radio.svelte'
  import type { PageProps, Station } from '$lib/types'
  import { clamp } from '$lib/utils/math'
  import { neighbour, songOf } from '$lib/utils/radio'

  const VOLUME_STEP = 5
  const props: PageProps['listen'] = $props()
  // As it was when the page opened: removing a favorite must not change what comes next.
  const list = $state.snapshot(untrack(() => props.list))
  let station = $state.raw<Station>($state.snapshot(untrack(() => props.station)))
  let started = $state(false)
  let since = $state(0) // ms
  let muted = $state(false)
  let ownFullscreen = $state(false)

  // The system can pause too: another app takes the sound, or the TV goes to its home screen.
  const on = $derived(started && !player.paused)
  const live = $derived(on && !player.buffering)
  const song = $derived(on ? songOf(player.song, station.name) : '')
  const favorite = $derived(isFavorite(station))
  const about = $derived([countryName(station.country), ...station.tags].filter(Boolean).join(' · '))

  function start() {
    started = true
    since = Date.now()
    send('load', { url: station.url, title: station.name, start: 0, headers: {}, volume: muted ? 0 : app.prefs.volume })
    countPlay(station)
  }
  function stop() {
    started = false
    send('stop', null)
  }
  const toggle = () => (on ? stop() : start())
  function zap(step: 1 | -1) {
    station = neighbour(list, station.id, step)
    start()
  }

  tellDiscordRadio(
    () => station,
    () => song,
    () => on,
    () => since,
  )
  followDesktop(() => radioPlaying(station, song, on, list.length > 1, app.profile === GUEST), {
    play: () => on || start(),
    pause: () => on && stop(),
    toggle,
    stop: () => back(),
    next: () => zap(1),
    previous: () => zap(-1),
  })

  // A live stream only ends when the connection is lost.
  $effect(() => {
    if (!player.error && !player.ended) return
    toast(t('This station does not answer. Try again, or pick another one.'))
    untrack(stop)
  })

  function setVolume(volume: number) {
    muted = false
    setPref('volume', volume)
    send('volume', volume)
  }
  function mute() {
    muted = !muted
    send('volume', muted ? 0 : app.prefs.volume)
  }
  function fullscreen() {
    ownFullscreen = toggleFullscreen(ownFullscreen) ?? ownFullscreen
  }
  const louder = (step: number) => platform.volume && setVolume(clamp(app.prefs.volume + step, 0, 100))

  function key(e: KeyboardEvent) {
    const shortcuts: Record<string, () => void> = {
      ...{ ' ': toggle, k: toggle, MediaPlayPause: toggle },
      ...{ MediaPlay: () => on || start(), MediaPause: stop, MediaStop: stop },
      ...{ MediaTrackNext: () => zap(1), MediaTrackPrevious: () => zap(-1) },
      ...{
        '+': () => louder(VOLUME_STEP),
        '-': () => louder(-VOLUME_STEP),
        m: () => platform.volume && mute(),
        f: () => platform.fullscreen && fullscreen(),
      },
    }
    const action = shortcuts[e.key]
    if (!action || e.ctrlKey || e.altKey || e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat || e.key === '+' || e.key === '-') action()
  }

  onMount(() => {
    start()
    const forget = closeFirst(() => {
      if (!ownFullscreen) return false
      fullscreen()
      return true
    })
    return () => {
      forget()
      send('stop', null)
      if (ownFullscreen) fullscreen()
    }
  })
</script>

<!-- Browser: Escape leaves full screen without telling the page any other way. -->
<svelte:document onfullscreenchange={() => (ownFullscreen = !!document.fullscreenElement)} />
<svelte:window onkeydowncapture={key} />

{#snippet icon(id: string, Icon: typeof Heart, label: string, onclick: () => void)}
  <button {id} class="icon" aria-label={label} title={label} {onclick}><Icon /></button>
{/snippet}

<div class="vt-content flex h-full flex-col items-center justify-center gap-6 bg-base-100 px-(--gutter) pt-16 pb-36 text-center">
  <StationLogo {station} class="w-64 short:w-36" />
  <div class="max-w-3xl">
    <h1 class="line-clamp-2 text-4xl font-bold text-balance narrow:text-2xl">{station.name}</h1>
    <p class="mt-3 text-white/60">{about}</p>
    <!-- Its room is kept: nothing moves when a song comes or goes. -->
    <p class="mt-5 flex min-h-14 items-start justify-center gap-2.5 text-xl font-semibold narrow:text-lg" aria-live="polite">
      {#if song}<Music class="mt-1 size-5 shrink-0 text-accent" /><span class="line-clamp-2 text-balance">{song}</span>{/if}
    </p>
  </div>
</div>

<Bar playing={on} live ontoggle={toggle}>
  {#snippet line()}
    <!-- In the place of the timeline: live has neither a start nor an end. -->
    <div class="flex h-7 items-center gap-3">
      <span
        role="status"
        class="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase transition-colors {live ? 'bg-error' : 'bg-white/20'}"
        >{live ? t('Live') : on ? t('Connecting…') : t('Stopped')}</span
      >
      <span class="h-2 flex-1 rounded-full transition-colors {live ? 'bg-white' : 'bg-white/24'}"></span>
    </div>
  {/snippet}
  {#if list.length > 1}
    {@render icon('previous', SkipBack, t('Previous station'), () => zap(-1))}
    {@render icon('next', SkipForward, t('Next station'), () => zap(1))}
  {/if}
  <p class="mr-auto ml-2 truncate text-sm font-medium text-white/55 narrow:ml-0">{station.quality}</p>
  <button
    id="favorite"
    class="icon"
    aria-pressed={favorite}
    aria-label={t('Favorite station')}
    title={favorite ? t('Remove from the favorites') : t('Add to the favorites')}
    onclick={() => toggleFavorite(station)}><Heart class={favorite ? 'fill-current' : ''} /></button
  >
  <Volume {muted} onmute={mute} onvolume={setVolume} />
  {#if platform.fullscreen}{@render icon('fullscreen', ownFullscreen ? Minimize : Maximize, t('Full screen (F)'), fullscreen)}{/if}
</Bar>
