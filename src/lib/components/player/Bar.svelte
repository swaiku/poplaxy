<script lang="ts">
  // Shape of the bar at the bottom of a player, for a video or a radio: the play button, then a line above the other buttons.
  import { Pause, Play, Square } from '@lucide/svelte'
  import type { Snippet } from 'svelte'
  import { t } from '$lib/i18n'

  interface Props {
    shown?: boolean
    playing: boolean
    /** Live cannot pause: it stops. */
    live?: boolean
    playButton?: HTMLElement
    ontoggle: () => void
    line: Snippet
    children: Snippet
  }
  let { shown = true, playing, live = false, playButton = $bindable(), ontoggle, line, children }: Props = $props()
  let buttons: HTMLElement
  // The line is the closest to the play button: without this, going right would land on the timeline, where the arrows seek.
  function toButtons(e: KeyboardEvent) {
    if (e.key !== 'ArrowRight') return
    e.preventDefault()
    e.stopPropagation()
    ;[...buttons.querySelectorAll('button')].find((b) => b.offsetParent)?.focus()
  }
  const Halt = $derived(live ? Square : Pause)
</script>

<div
  class="absolute inset-x-6 bottom-6 touch:bottom-3 mx-auto flex max-w-7xl items-center gap-3 transition-opacity duration-250 narrow:inset-x-3 narrow:bottom-3 narrow:gap-2 {shown
    ? ''
    : 'pointer-events-none opacity-0'}"
>
  <button
    id="toggle"
    bind:this={playButton}
    data-first
    class="icon surface size-20 rounded-3xl narrow:size-14 touch:size-14"
    aria-label={!playing ? t('Play') : live ? t('Stop') : t('Pause')}
    title={live ? t('Play or stop (Space)') : t('Play or pause (Space)')}
    onclick={ontoggle}
    onkeydown={toButtons}
  >
    {#if playing}<Halt class="fill-current" />{:else}<Play class="translate-x-[6%] fill-current" />{/if}
  </button>
  <div class="surface min-w-0 flex-1 rounded-3xl px-5 pt-2 pb-2.5 narrow:px-4 touch:px-4 touch:pt-0.5 touch:pb-1">
    {@render line()}
    <div bind:this={buttons} class="lrud-container flex items-center gap-1" data-block-exit="right">{@render children()}</div>
  </div>
</div>
