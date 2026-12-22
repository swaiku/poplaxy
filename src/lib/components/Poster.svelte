<script lang="ts">
  import { platform } from '$lib/platform'
  import type { Meta } from '$lib/types'
  import type { Snippet } from 'svelte'
  import { years } from '$lib/utils/protocol'
  import Score from './Score.svelte'
  import { timer } from '$lib/utils/timer'
  import { push } from '$lib/state/navigation'
  interface Props {
    meta: Meta
    uid: string
    /** Place in the list. */
    i?: number
    /** The card opens in 16:9 when the selection stops on it. */
    wide?: boolean
    /** Next to the selected card: its wide picture gets ready in the background. */
    near?: boolean
    /** Movie featured on the home page; its card stays open. */
    active?: boolean
    /** Countdown of the featured movie. */
    gauge?: Snippet
    onselect?: () => void
    onactive?: () => void
    onopen?: () => void
  }
  let { meta, uid, onselect, onactive, onopen, wide = false, near = false, active, gauge, i = 0 }: Props = $props()
  let broken = $state(false)
  let noWide = $state(false)
  let noLogo = $state(false)
  let focused = $state(false)
  const opened = $derived(active ?? focused)
  function open() {
    focused = true
    onactive?.()
  }
  let ready = $state(false)
  const OPENING = 700 // ms: a card that is only crossed does not open
  const opening = timer()
  // The TV takes too long to decode the 1080p picture for a card.
  const background = $derived(
    noWide
      ? undefined
      : platform.slow
        ? meta.background?.replace('metahub.space/background/medium/', 'metahub.space/background/small/')
        : meta.background,
  )
</script>

<!-- wide: see .card in app.css. The poster keeps its size, the wide picture appears on top of it. -->
<button
  id={uid}
  style:--i={Math.min(i, 9)}
  class="tile enter relative shrink-0 cursor-pointer overflow-hidden rounded-box bg-base-300 {wide ? 'card' : ''} {opened
    ? 'open'
    : ''} {wide ? '' : 'aspect-2/3 w-36'}"
  aria-label={meta.name}
  onfocus={() => {
    if (wide) opening.start(open, OPENING)
    onselect?.()
  }}
  onblur={() => {
    opening.clear()
    focused = false
  }}
  onclick={() => {
    onopen?.()
    push('detail', { preview: meta })
  }}
>
  {#if meta.poster && !broken}
    <img
      src={meta.poster}
      alt=""
      loading={platform.slow ? 'eager' : 'lazy'}
      decoding="async"
      class="h-full object-cover {wide && background ? 'absolute top-0 left-1/2 w-36 max-w-none -translate-x-1/2' : 'w-full'}"
      onerror={() => (broken = true)}
    />
  {:else}
    <span class="grid size-full place-items-center p-2 text-center font-semibold">{meta.name}</span>
  {/if}
  {#if wide && (near || opened)}
    <span class="wide absolute inset-y-0 left-1/2 w-96 -translate-x-1/2 {opened && (ready || !background) ? '' : 'opacity-0'}">
      {#if background}<img
          src={background}
          alt=""
          decoding="async"
          class="size-full object-cover"
          onload={() => (ready = true)}
          onerror={() => (noWide = true)}
        />{/if}
      <span
        class="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-linear-to-t from-black/90 to-transparent p-4 pt-12 text-left {gauge
          ? 'pb-6'
          : ''} text-sm font-semibold"
      >
        {#if meta.logo && !noLogo}<img
            src={meta.logo}
            alt=""
            decoding="async"
            class="h-14 max-w-56 object-contain object-left-bottom"
            onerror={() => (noLogo = true)}
          />{:else}<span class="truncate">{meta.name}</span>{/if}
        <span class="flex shrink-0 flex-col items-end gap-1 font-normal text-white/70"
          >{#if meta.imdbRating}<Score name="IMDb" value={meta.imdbRating} />{/if}{years(meta)}</span
        >
      </span>
      {#if gauge}
        <span class="absolute inset-x-4 bottom-2.5 h-1 overflow-hidden rounded-full bg-white/25">{@render gauge()}</span>
      {/if}
    </span>
  {/if}
</button>
