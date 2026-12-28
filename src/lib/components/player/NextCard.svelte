<script lang="ts">
  // Card of the next episode, over the end of the current one.
  import { Play, X } from '@lucide/svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import { fade } from 'svelte/transition'
  import { FADE } from '$lib/utils/motion'
  import { t } from '$lib/i18n'
  import { episodeTag } from '$lib/i18n/format'
  import { app } from '$lib/state/app.svelte'
  import { fetchPictures } from '$lib/state/catalog'
  import type { Meta, Video } from '$lib/types'
  import { clock } from '$lib/utils/time'

  interface Props {
    meta: Meta
    next: Video
    /** Seconds before it starts by itself, null when it waits for the viewer. */
    left: number | null
    /** The controls are hidden: there is room lower. */
    low: boolean
    watchButton?: HTMLElement
    onignore: () => void
    onwatch: () => void
  }
  let { meta, next, left, low, watchButton = $bindable(), onignore, onwatch }: Props = $props()
  const thumbnail = $derived(meta.videos?.find((v) => v.id === next.id)?.thumbnail)
  const broken = new SvelteSet<string>()
  let found = $state<string>() // elsewhere, when the addon has none
  const missing = $derived(!thumbnail || broken.has(thumbnail))
  $effect(() => {
    const { id, season } = next
    if (missing && season) fetchPictures(meta, season).then((pictures) => id === next.id && (found = pictures[id]))
  })
  const picture = $derived([thumbnail, found, meta.background].find((src) => src && !broken.has(src)))
  const blurred = $derived(app.prefs.blurUnseen && picture !== meta.background && !app.seen.includes(next.id))
</script>

<section
  data-offer
  class="surface above-bar {low ? 'low' : ''} flex w-136 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-3xl"
  aria-label={t('Up next')}
  transition:fade={{ duration: FADE.offer }}
>
  {#if picture}
    <div class="relative w-48 shrink-0 overflow-hidden bg-base-300 max-[480px]:hidden">
      <img
        src={picture}
        alt=""
        class="absolute inset-0 size-full object-cover {blurred ? 'scale-110 blur-lg' : ''}"
        onerror={() => broken.add(picture)}
      />
    </div>
  {/if}
  <div class="flex min-w-0 flex-1 flex-col gap-1 p-4">
    <p class="truncate text-sm text-white/60">{t('Up next: {name}', { name: meta.name })}</p>
    <p class="line-clamp-2 font-bold">{next.name || t('Next episode')}</p>
    <p class="text-sm text-white/60">{episodeTag(next)}</p>
    <div class="mt-auto flex justify-end gap-2 pt-3">
      <button id="ignore-next" class="pill h-11! px-4!" onclick={onignore}><X class="size-4" />{t('Ignore')}</button>
      <button id="watch-next" bind:this={watchButton} class="pill h-11! bg-white/20 px-4!" onclick={onwatch}
        ><Play class="size-4 fill-current" />{t('Watch')}{#if left !== null}<span class="tabular-nums opacity-60"
            >{left < 60 ? `${left} s` : clock(left)}</span
          >{/if}</button
      >
    </div>
  </div>
</section>
