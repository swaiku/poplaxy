<script lang="ts">
  // On the TV: a video that a phone sent. The phone holds everything else, such as the languages and the next episode.
  import { onMount } from 'svelte'
  import Bar from '$lib/components/player/Bar.svelte'
  import Slider from '$lib/components/Slider.svelte'
  import { t } from '$lib/i18n'
  import { player, send } from '$lib/player/engine.svelte'
  import { createSeeker } from '$lib/player/seeker.svelte'
  import { app } from '$lib/state/app.svelte'
  import { back } from '$lib/state/navigation'
  import { receiver } from '$lib/state/receiver.svelte'
  import { clock } from '$lib/utils/time'
  import { timer } from '$lib/utils/timer'

  // ms
  const CONTROLS_SHOWN = 3500 // as in the video player
  const LEFT_AT_END = 30_000 // the phone may be looking for the next episode, or be gone
  const entry = app.stack.at(-1)!
  const seeker = createSeeker()
  let awake = $state(true)
  let playButton = $state<HTMLElement>()
  let timeline = $state<HTMLElement>()
  const done = $derived(player.ended || !!player.error)
  const shown = $derived(awake || player.paused || done)

  const sleeping = timer()
  function wake() {
    awake = true
    sleeping.start(() => (awake = false), CONTROLS_SHOWN)
  }
  function toggle() {
    wake()
    player.paused = !player.paused
    send('pause', player.paused)
  }
  function seekTo(to: number) {
    wake()
    if (player.dur && player.seekable) seeker.seekTo(to)
  }
  const leave = () => app.stack.at(-1) === entry && back()

  function key(e: KeyboardEvent) {
    const side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const hidden = !shown
    if (['MediaPlayPause', 'MediaPlay', 'MediaPause', ' '].includes(e.key)) toggle()
    else if (side && (hidden || document.activeElement === timeline)) {
      timeline?.focus()
      seekTo(seeker.pos + side * app.prefs.step)
    } else if (hidden && e.key === 'Enter') {
      playButton?.focus()
      toggle()
    } else if (hidden && e.key.startsWith('Arrow')) {
      playButton?.focus()
      wake()
    } else return wake()
    e.preventDefault()
    e.stopPropagation()
  }

  $effect(() => {
    if (!done) return
    const waiting = setTimeout(leave, LEFT_AT_END)
    return () => clearTimeout(waiting)
  })
  $effect(() => {
    document.documentElement.classList.toggle('idle', !shown)
    send('lift', shown)
  })
  onMount(() => {
    document.documentElement.classList.add('playing')
    wake()
    return () => {
      seeker.reset()
      sleeping.clear()
      receiver.left()
      document.documentElement.classList.remove('playing', 'idle')
    }
  })
</script>

<!-- Behind another app, the phone could start it again without anyone seeing it. -->
<svelte:document onvisibilitychange={() => document.hidden && leave()} />
<svelte:window onkeydowncapture={key} />

<div class="pointer-events-none absolute inset-0 transition-opacity duration-250 {shown ? '' : 'opacity-0'}">
  <div class="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-black/60 to-transparent"></div>
  <div class="absolute top-5 left-21 flex h-11 flex-col justify-center">
    <h1 class="max-w-[60vw] truncate text-lg leading-tight font-bold">{receiver.title}</h1>
    <p class="max-w-[60vw] truncate text-xs text-soft">{t('From {name}', { name: receiver.from })}</p>
  </div>
</div>

{#if player.error}
  <p class="absolute inset-0 grid place-content-center px-(--gutter) text-center" role="alert">
    {t('Playback failed: {reason}', { reason: t(player.error.replace(/ \(\w+\)$/, '')) })}
  </p>
{:else if player.buffering}
  <span class="loading loading-spinner pointer-events-none absolute top-1/2 left-1/2 size-12 -translate-1/2"></span>
{/if}

<Bar {shown} playing={!player.paused} bind:playButton ontoggle={toggle}>
  {#snippet line()}
    <Slider
      id="timeline"
      bind:el={timeline}
      value={seeker.pos}
      max={player.dur || 1}
      loaded={player.loaded}
      label={t('Position')}
      text={clock}
      onchange={seekTo}
    />
  {/snippet}
  <p class="ml-2 text-sm font-medium tabular-nums">{clock(seeker.pos)} <span class="text-faint">/ {clock(player.dur)}</span></p>
</Bar>
