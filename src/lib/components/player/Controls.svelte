<script module lang="ts">
  import type { TimelinePart } from '$lib/types'
  export type PanelName = 'sub' | 'audio' | 'image' | 'chapters'
  type Name = (part?: TimelinePart) => string

  export const partAt = (parts: TimelinePart[], pos: number) => parts.findLast((p) => pos >= p.from) ?? parts[0]
  /** Parts that have a name, neighbours with the same name counting as one. */
  export const namedParts = (parts: TimelinePart[], name: Name) => parts.filter((p, i) => name(p) && name(p) !== name(parts[i - 1]))
</script>

<script lang="ts">
  // Bar at the bottom of the player: play button, timeline, volume and panels.
  import {
    AudioLines,
    Captions,
    ListVideo,
    Maximize,
    Minimize,
    Pause,
    Play,
    Proportions,
    RotateCcw,
    RotateCw,
    SkipForward,
    Volume2,
    VolumeX,
  } from '@lucide/svelte'
  import Slider from '$lib/components/Slider.svelte'
  import { locale, t } from '$lib/i18n'
  import { platform } from '$lib/platform'
  import { player } from '$lib/player/engine.svelte'
  import { app } from '$lib/state/app.svelte'
  import { clock } from '$lib/utils/time'

  interface Props {
    shown: boolean
    /** Position shown, which may be ahead of the player while seeking. */
    pos: number
    parts: TimelinePart[]
    partName: Name
    /** Open panel. */
    panel: PanelName | ''
    muted: boolean
    fullscreen: boolean
    playButton?: HTMLElement
    timeline?: HTMLElement
    ontoggle: () => void
    onseek: (to: number) => void
    onpanel: (panel: PanelName) => void
    /** Missing when there is no next episode. */
    onnext?: () => void
    onvolume: (volume: number) => void
    onmute: () => void
    onfullscreen: () => void
  }
  let {
    shown,
    pos,
    parts,
    partName,
    panel,
    muted,
    fullscreen,
    playButton = $bindable(),
    timeline = $bindable(),
    ontoggle,
    onseek,
    onpanel,
    onnext,
    onvolume,
    onmute,
    onfullscreen,
  }: Props = $props()

  let buttons = $state<HTMLElement>()
  // The timeline is the closest to the play button: without this, going right would land on it, where the arrows seek.
  function toButtons(e: KeyboardEvent) {
    if (e.key !== 'ArrowRight') return
    e.preventDefault()
    e.stopPropagation()
    ;[...(buttons?.querySelectorAll('button') ?? [])].find((b) => b.offsetParent)?.focus()
  }

  let now = $state(Date.now())
  $effect(() => {
    const second = setInterval(() => (now = Date.now()), 1000)
    return () => clearInterval(second)
  })
  const endsAt = $derived(new Date(now + (player.dur - pos) * 1000).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }))
</script>

{#snippet icon(id: string, Icon: typeof Play, label: string, onclick: () => void, open?: boolean)}
  <button {id} class="icon" aria-label={label} title={label} aria-expanded={open} {onclick}><Icon /></button>
{/snippet}
{#snippet jump(id: string, Icon: typeof Play, label: string, by: number)}
  <button {id} class="icon relative" aria-label={label} title={label} onclick={() => onseek(pos + by)}
    ><Icon class="size-7! stroke-[1.5]" /><span class="absolute inset-0 grid place-items-center pt-px text-[0.6rem] font-bold"
      >{Math.abs(by)}</span
    ></button
  >
{/snippet}

<div
  class="absolute inset-x-6 bottom-6 mx-auto flex max-w-7xl items-center gap-3 transition-opacity duration-250 narrow:inset-x-3 narrow:bottom-3 narrow:gap-2 {shown
    ? ''
    : 'pointer-events-none opacity-0'}"
>
  <button
    id="toggle"
    bind:this={playButton}
    data-first
    class="icon surface size-20 narrow:size-14"
    aria-label={player.paused ? t('Play') : t('Pause')}
    title={t('Play or pause (Space)')}
    onclick={ontoggle}
    onkeydown={toButtons}
  >
    {#if player.paused}<Play class="translate-x-[6%] fill-current" />{:else}<Pause class="fill-current" />{/if}
  </button>
  <div class="surface min-w-0 flex-1 rounded-3xl px-5 pt-2 pb-2.5 narrow:px-4">
    <Slider
      id="timeline"
      bind:el={timeline}
      value={pos}
      max={player.dur || 1}
      {parts}
      label={t('Position')}
      text={clock}
      tip={(v: number) => [clock(v), partName(parts.find((p) => v >= p.from && v <= p.to))].filter(Boolean).join(' · ')}
      onchange={onseek}
    />
    <div bind:this={buttons} class="lrud-container flex items-center gap-1" data-block-exit="right">
      <div class="flex gap-1 narrow:hidden">
        {@render jump('rewind', RotateCcw, t('Back {step} s (←)', { step: app.prefs.step }), -app.prefs.step)}
        {@render jump('forward', RotateCw, t('Forward {step} s (→)', { step: app.prefs.step }), app.prefs.step)}
      </div>
      {#if onnext}{@render icon('next', SkipForward, t('Next episode'), onnext)}{/if}
      <p class="mr-auto ml-2 truncate narrow:ml-0 text-sm font-medium tabular-nums">
        {clock(pos)} <span class="text-white/55 max-[560px]:hidden">/ {clock(player.dur)}</span>{#if player.dur}<span
            class="ml-3 text-white/55 max-[660px]:hidden">{t('Ends at {time}', { time: endsAt })}</span
          >{/if}
      </p>
      {#if namedParts(parts, partName).length}
        <button
          id="open-chapters"
          class="chapter"
          title={t('Chapters')}
          aria-expanded={panel === 'chapters'}
          onclick={() => onpanel('chapters')}
          ><ListVideo class="size-4 shrink-0" /><span class="truncate narrow:hidden">{partName(partAt(parts, pos)) || t('Chapters')}</span
          ></button
        >
      {/if}
      {#if platform.volume}
        <div class="max-[480px]:hidden">
          {@render icon('mute', muted ? VolumeX : Volume2, muted ? t('Sound on (M)') : t('Sound off (M)'), onmute)}
        </div>
        <Slider
          id="volume"
          skip
          class="mr-2 w-24 narrow:hidden!"
          value={muted ? 0 : app.prefs.volume}
          max={100}
          step={5}
          label={t('Volume (+ and −)')}
          tip={(v) => `${v}%`}
          onchange={onvolume}
        />
      {/if}
      {@render icon('open-sub', Captions, t('Subtitles (C)'), () => onpanel('sub'), panel === 'sub')}
      {@render icon('open-audio', AudioLines, t('Audio language'), () => onpanel('audio'), panel === 'audio')}
      {@render icon('open-image', Proportions, t('Picture format'), () => onpanel('image'), panel === 'image')}
      {#if platform.fullscreen}{@render icon('fullscreen', fullscreen ? Minimize : Maximize, t('Full screen (F)'), onfullscreen)}{/if}
    </div>
  </div>
</div>
