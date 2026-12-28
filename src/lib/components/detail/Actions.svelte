<script lang="ts">
  // What can be done with a title: play it, pick a source, keep it in a list…
  import { Bookmark, Check, Clapperboard, Eye, Heart, List, Play, RotateCcw } from '@lucide/svelte'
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
  }
  let { meta, full, target, started, loading, busy, playButton = $bindable(), onplay, onsources, ontrailer }: Props = $props()

  const LISTS = [
    { list: 'watchlist', label: t('My list'), icon: Bookmark },
    { list: 'liked', label: t('I like it'), icon: Heart },
  ] as const
  const isSeries = $derived(meta.type === 'series')
  const seen = $derived(isWatched(meta, app.seen))
  const seenLabel = $derived(seen ? t('Watched') : isSeries ? t('Mark every episode as watched') : t('Mark as watched'))
</script>

<!-- On a phone: what starts something on the first line, the rest below. -->
<div class="flex flex-wrap gap-3">
  <button
    bind:this={playButton}
    id="play-{meta.id}"
    data-first
    class="btn btn-lg docked:narrow:-order-1 docked:narrow:flex-[1_1_45%] {layout.docked ? 'btn-primary' : ''}"
    aria-busy={busy}
    onclick={() => onplay()}
  >
    {#if busy || loading}<span class="loading loading-spinner"></span>{:else}<Play class="size-5 fill-current" />{/if}
    {started ? t('Resume') : t('Play')}{isSeries && target ? ` ${episodeTag(target)}` : ''}
  </button>
  {#if started}<button
      id="restart-{meta.id}"
      class="btn btn-lg btn-circle"
      aria-label={t('Start over')}
      title={t('Start over')}
      onclick={() => onplay(0)}><RotateCcw class="size-5" /></button
    >{/if}
  {#if target}
    <button id="sources-{meta.id}" class="btn btn-lg docked:narrow:-order-1 docked:narrow:flex-[1_1_45%]" onclick={onsources}
      ><List class="size-5" />{t('Sources')}</button
    >
  {/if}
  {#each LISTS as { list, label, icon: Icon } (list)}
    {const on = $derived(app[list].some((m) => m.id === meta.id))}
    <button
      id="{list}-{meta.id}"
      class="btn btn-lg btn-circle"
      aria-label={label}
      aria-pressed={on}
      title={label}
      onclick={() => toggle(list, $state.snapshot(full))}><Icon class="size-5 {on ? 'fill-current' : ''}" /></button
    >
  {/each}
  {#if !loading && watchable(meta).length}<button
      id="seen-{meta.id}"
      class="btn btn-lg btn-circle"
      aria-label={seenLabel}
      aria-pressed={seen}
      title={seenLabel}
      onclick={() => toggleSeen(meta)}
      >{#if seen}<Check class="size-5" strokeWidth={3} />{:else}<Eye class="size-5" />{/if}</button
    >{/if}
  {#if ontrailer}<button
      id="trailer-{meta.id}"
      class="btn btn-lg btn-circle"
      aria-label={t('Trailer')}
      title={t('Trailer')}
      onclick={ontrailer}><Clapperboard class="size-5" /></button
    >{/if}
</div>
