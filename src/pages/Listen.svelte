<script lang="ts">
  // A radio station being played. Live has no position: instead of a pause, it stops, and starts again from the present.
  import { Heart, Maximize, Minimize, Moon, Music, SkipBack, SkipForward } from '@lucide/svelte'
  import { onMount, tick, untrack } from 'svelte'
  import Bar from '$lib/components/player/Bar.svelte'
  import Volume from '$lib/components/player/Volume.svelte'
  import Smoke from '$lib/components/radio/Smoke.svelte'
  import SleepPanel from '$lib/components/radio/SleepPanel.svelte'
  import StationLogo from '$lib/components/radio/StationLogo.svelte'
  import { t } from '$lib/i18n'
  import { countryName } from '$lib/i18n/format'
  import { platform, toggleFullscreen, windowAction } from '$lib/platform'
  import { app } from '$lib/state/app.svelte'
  import { radio } from '$lib/state/listening.svelte'
  import { back, closeFirst } from '$lib/state/navigation'
  import { isFavorite, toggleFavorite } from '$lib/state/radio.svelte'
  import type { PageProps } from '$lib/types'
  import { clamp } from '$lib/utils/math'
  import { timer } from '$lib/utils/timer'
  import { focus, mouseTracker } from '$lib/utils/remote'

  const VOLUME_STEP = 5
  const CONTROLS_SHOWN = 3500 // ms, as in the video player
  const props: PageProps['listen'] = $props()
  const entry = app.stack.at(-1)!
  untrack(() => props.station && radio.play(props.station, props.list))
  const station = $derived(radio.station!)
  let ownFullscreen = $state(false)
  let timing = $state(false) // the panel of the sleep timer is open

  // The bar leaves the station alone, like during a movie.
  let awake = $state(true)
  const shown = $derived(awake || timing || !radio.on)
  const moved = mouseTracker()
  const sleeping = timer()
  function wake() {
    awake = true
    sleeping.start(() => (awake = false), CONTROLS_SHOWN)
  }
  $effect(() => {
    if (!radio.asleep) wake()
    return sleeping.clear
  })
  $effect(() => {
    document.documentElement.classList.toggle('idle', !shown)
    windowAction(shown ? 'awake' : 'idle') // window buttons
  })

  const favorite = $derived(isFavorite(station))
  const about = $derived([countryName(station.country), ...station.tags].filter(Boolean).join(' · '))
  const sleep = $derived(radio.sleepIn ? t('Stops in {minutes} min', { minutes: radio.sleepIn }) : '')

  // Closed from the desktop.
  $effect(() => {
    if (!radio.open) untrack(() => app.stack.at(-1) === entry && back())
  })

  async function openTimer() {
    if (timing) return closeTimer()
    timing = true
    await tick()
    focus(document.querySelector<HTMLElement>('[data-modal] [aria-checked="true"]'), true)
  }
  function closeTimer() {
    timing = false
    tick().then(() => document.getElementById('sleep')?.focus())
  }
  function fullscreen() {
    ownFullscreen = toggleFullscreen(ownFullscreen) ?? ownFullscreen
  }
  const louder = (step: number) => platform.volume && radio.volume(clamp(app.prefs.volume + step, 0, 100))

  function key(e: KeyboardEvent) {
    const shortcuts: Record<string, () => void> = {
      ...{ ' ': radio.toggle, k: radio.toggle },
      ...{
        '+': () => louder(VOLUME_STEP),
        '-': () => louder(-VOLUME_STEP),
        m: () => platform.volume && radio.mute(),
        f: () => platform.fullscreen && fullscreen(),
      },
    }
    if (radio.asleep) return
    // The first press on the arrows or OK only brings the bar back.
    if (!shown && (e.key.startsWith('Arrow') || e.key === 'Enter')) {
      e.preventDefault()
      e.stopPropagation()
      return wake()
    }
    wake()
    const action = shortcuts[e.key]
    if (!action || e.ctrlKey || e.altKey || e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat || e.key === '+' || e.key === '-') action()
  }

  onMount(() => {
    const forget = closeFirst(() => {
      if (timing) closeTimer()
      else if (ownFullscreen) fullscreen()
      else return false
      return true
    })
    return () => {
      forget()
      if (!radio.on) radio.close() // otherwise it goes on in the menu
      if (ownFullscreen) fullscreen()
      document.documentElement.classList.remove('idle')
      windowAction('awake')
    }
  })
</script>

<!-- Browser: Escape leaves full screen without telling the page any other way. -->
<svelte:document onfullscreenchange={() => (ownFullscreen = !!document.fullscreenElement)} />
<svelte:window onkeydowncapture={key} onpointermove={(e) => moved(e) && wake()} onpointerdown={wake} />

{#snippet icon(id: string, Icon: typeof Heart, label: string, onclick: () => void, expanded?: boolean)}
  <button {id} class="icon" aria-label={label} title={label} aria-expanded={expanded} {onclick}><Icon /></button>
{/snippet}

<!-- Under the bars of a phone too, like the picture of a title. -->
<div class="vt-backdrop absolute inset-0">
  {#if radio.on && !radio.asleep && !radio.small}<Smoke {station} />{/if}
</div>
<!-- Without much height, the logo goes next to the text. -->
<div
  class="vt-content relative flex h-full flex-col items-center justify-center gap-6 px-(--gutter) pt-16 pb-36 text-center short:flex-row short:gap-8 short:pb-28 short:text-left"
>
  <StationLogo {station} class="w-64 shrink-0 short:w-36" />
  <div class="max-w-3xl">
    <h1 class="line-clamp-2 text-4xl font-bold text-balance narrow:text-2xl">{station.name}</h1>
    <p class="mt-3 text-white/60">{about}</p>
    <!-- Its room is kept: nothing moves when a song comes or goes. -->
    <p class="mt-5 min-h-14 text-xl font-semibold narrow:text-lg" aria-live="polite">
      <!-- In the text: next to it, the icon would stay at the edge of a title on two lines. -->
      {#if radio.song}<span class="line-clamp-2 text-balance"
          ><span><Music class="mr-2.5 inline size-5 align-[-0.15em] text-accent" />{radio.song}</span></span
        >{/if}
    </p>
  </div>
</div>

{#if timing}
  <!-- As in the video player: a click next to the panel closes it. -->
  <button tabindex="-1" class="absolute inset-0 cursor-default" aria-hidden="true" onclick={closeTimer}></button>
{/if}
<Bar {shown} playing={radio.on} live ontoggle={radio.toggle}>
  {#snippet line()}
    <!-- In the place of the timeline: live has neither a start nor an end. -->
    <div class="flex h-7 items-center gap-3">
      <span
        role="status"
        class="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase transition-colors {radio.live ? 'bg-error' : 'bg-white/20'}"
        >{radio.status}</span
      >
      <span class="h-2 flex-1 rounded-full transition-colors {radio.live ? 'bg-white' : 'bg-white/24'}"></span>
    </div>
  {/snippet}
  {#if radio.several}
    {@render icon('previous', SkipBack, t('Previous station'), () => radio.zap(-1))}
    {@render icon('next', SkipForward, t('Next station'), () => radio.zap(1))}
  {/if}
  <p class="mr-auto ml-2 truncate text-sm font-medium text-white/55 narrow:ml-0">{sleep || station.quality}</p>
  {@render icon('sleep', Moon, sleep ? `${t('Sleep timer')}, ${sleep}` : t('Sleep timer'), openTimer, timing)}
  <button
    id="favorite"
    class="icon"
    aria-pressed={favorite}
    aria-label={t('Favorite station')}
    title={favorite ? t('Remove from the favorites') : t('Add to the favorites')}
    onclick={() => toggleFavorite(station)}><Heart class={favorite ? 'fill-current' : ''} /></button
  >
  <Volume muted={radio.muted} onmute={radio.mute} onvolume={radio.volume} />
  {#if platform.fullscreen}{@render icon('fullscreen', ownFullscreen ? Minimize : Maximize, t('Full screen (F)'), fullscreen)}{/if}
</Bar>

{#if timing}<SleepPanel />{/if}
