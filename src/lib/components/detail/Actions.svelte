<script lang="ts">
  // What can be done with a title: play it, pick a source, keep it in a list…
  import { Bookmark, Check, Clapperboard, Eye, Heart, List, Play, Puzzle, RotateCcw } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { episodeTag } from '$lib/i18n/format'
  import { app } from '$lib/state/app.svelte'
  import { layout } from '$lib/state/layout.svelte'
  import { toggle, toggleSeen } from '$lib/state/playback'
  import type { Meta, Video } from '$lib/types'
  import { isWatched, watchable } from '$lib/utils/progress'

  interface Props {
    meta: Meta
    /** The same with everything the services add to it: what the lists keep. */
    full: Meta
    /** What "Play" starts. */
    target?: Video
    started: boolean
    loading: boolean
    busy: boolean
    playButton?: HTMLElement
    onplay: (from?: number) => void
    onsources: () => void
    ontrailer?: () => void
    /** Instead of playing, when no addon gives videos. */
    onaddon?: () => void
  }
  let { meta, full, target, started, loading, busy, playButton = $bindable(), onplay, onsources, ontrailer, onaddon }: Props = $props()

  const LISTS = [
    { list: 'watchlist', label: t('My list'), icon: Bookmark },
    { list: 'liked', label: t('I like it'), icon: Heart },
  ] as const
  const isSeries = $derived(meta.type === 'series')
  const seen = $derived(isWatched(meta, app.seen))
  const seenLabel = $derived(seen ? t('Watched') : isSeries ? t('Mark every episode as watched') : t('Mark as watched'))
</script>

{#snippet named(id: string, Icon: typeof Play, label: string, onclick: () => void, pressed?: boolean, look = '')}
  <button
    id="{id}-{meta.id}"
    class="btn btn-lg btn-square relative"
    aria-label={label}
    aria-pressed={pressed}
    title={layout.docked ? label : undefined}
    {onclick}><Icon class="size-5 {look}" /><span class="name" aria-hidden="true">{label}</span></button
  >
{/snippet}

<!-- On a phone: what starts something on the first line, the rest below. Together, their widths leave no room for another button. -->
<div class="flex flex-wrap gap-3">
  <button
    bind:this={playButton}
    id="play-{meta.id}"
    data-first
    class="btn btn-lg docked:narrow:-order-1 docked:narrow:px-3 docked:narrow:text-base whitespace-nowrap {onaddon
      ? 'docked:narrow:w-full'
      : 'docked:narrow:grow docked:max-sm:basis-[54%]'} {layout.docked ? 'btn-primary' : ''}"
    aria-busy={busy}
    onclick={() => (onaddon ? onaddon() : onplay())}
  >
    {#if onaddon}<Puzzle class="size-5" />{t('Add an addon')}
    {:else}
      {#if busy || loading}<span class="loading loading-spinner"></span>{:else}<Play class="size-5 fill-current" />{/if}
      {started ? t('Resume') : t('Play')}{isSeries && target ? ` ${episodeTag(target)}` : ''}
    {/if}
  </button>
  {#if started}{@render named('restart', RotateCcw, t('Start over'), () => onplay(0))}{/if}
  {#if target && !onaddon}
    <button
      id="sources-{meta.id}"
      class="btn btn-lg docked:narrow:-order-1 docked:narrow:grow docked:max-sm:basis-[34%] docked:narrow:px-3 docked:narrow:text-base"
      onclick={onsources}><List class="size-5" />{t('Sources')}</button
    >
  {/if}
  {#each LISTS as { list, label, icon } (list)}
    {const on = $derived(app[list].some((m) => m.id === meta.id))}
    {@render named(list, icon, label, () => toggle(list, $state.snapshot(full)), on, on ? 'fill-current' : '')}
  {/each}
  {#if !loading && watchable(meta).length}
    {@render named('seen', seen ? Check : Eye, seenLabel, () => toggleSeen(meta), seen, seen ? 'stroke-3' : '')}
  {/if}
  {#if ontrailer}{@render named('trailer', Clapperboard, t('Trailer'), ontrailer)}{/if}
</div>
