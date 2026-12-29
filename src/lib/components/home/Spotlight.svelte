<script lang="ts">
  import { t } from '$lib/i18n'
  import type { Meta } from '$lib/types'
  import { Play, Info } from '@lucide/svelte'
  import { app } from '$lib/state/app.svelte'
  import { fetchCredits, fetchMeta } from '$lib/state/catalog'
  import { layout } from '$lib/state/layout.svelte'
  import { push } from '$lib/state/navigation'
  import { watch } from '$lib/state/playback'
  import type { Snippet } from 'svelte'
  import { inUse } from '$lib/utils/remote'
  import Title from '../Title.svelte'
  interface Props {
    meta: Meta
    /** Next title, with its countdown: shown here when the row below does not already show them. */
    next?: Meta
    gauge: Snippet
    onnext: () => void
    /** The title must not change while this is true. */
    onhold: (held: boolean) => void
  }
  let { meta, next, gauge, onnext, onhold }: Props = $props()
  let busy = $state(false)
  let used = false // the selection is on the buttons
  const hold = () => onhold(used || busy)

  const started = $derived(app.progress.some((e) => e.meta.id === meta.id && e.pos))

  // The addons mostly answer in English: with a TMDB key, the text is in the language of the app.
  let description = $state<string>()
  let details = $state.raw<Meta | null>(null) // TMDB does not have the IMDb rating
  $effect(() => {
    const { id } = meta
    description = undefined
    details = null
    fetchCredits(meta).then((found) => meta.id === id && (description = found.description))
    if (!meta.imdbRating) fetchMeta(meta.type, id).then((found) => meta.id === id && (details = found))
  })

  async function start() {
    if (busy) return
    busy = true
    hold()
    await watch($state.snapshot(meta))
    busy = false
    hold()
  }
</script>

<section
  class="flex shrink-0 flex-wrap items-end justify-between gap-4 px-(--gutter)"
  aria-label={t('Featured')}
  data-snap="end"
  data-block-exit="left right"
>
  <div class="flex min-w-0 flex-col gap-4">
    <Title
      meta={{
        ...meta,
        description: description ?? meta.description ?? details?.description,
        imdbRating: meta.imdbRating ?? details?.imdbRating,
      }}
    />
    <!-- The title does not change just before the press. -->
    <div class="flex gap-3 self-start" {@attach inUse((now) => ((used = now), hold()))}>
      <button id="spot-play" class="btn btn-lg {layout.docked ? 'btn-primary' : ''}" aria-busy={busy} onclick={start}>
        {#if busy}<span class="loading loading-spinner size-5"></span>{:else}<Play class="size-5 fill-current" />{/if}{started
          ? t('Resume')
          : t('Play')}
      </button>
      <button id="spot-info" class="btn btn-lg" onclick={() => push('detail', { preview: meta })}
        ><Info class="size-5" />{t('More info')}</button
      >
    </div>
  </div>
  {#if next}
    <!-- On a phone, only its countdown: the picture would leave a hole next to it. -->
    <div class="ml-auto w-52 narrow:w-36 docked:narrow:w-full">
      <p class="mb-2 docked:narrow:hidden text-sm font-semibold text-soft">{t('Up next')}</p>
      <button
        id="spot-next"
        class="tile relative block aspect-video w-full docked:narrow:aspect-auto docked:narrow:h-1 cursor-pointer overflow-hidden rounded-box bg-base-300"
        aria-label={t('Up next: {name}', { name: next.name })}
        onclick={onnext}
      >
        {#key next.id}
          <img src={next.background} alt="" decoding="async" class="size-full object-cover docked:narrow:hidden" />
          <span
            class="absolute inset-x-0 bottom-0 truncate docked:narrow:hidden bg-linear-to-t from-black/90 to-transparent px-3 pt-8 pb-5 text-left text-sm font-semibold"
            >{next.name}</span
          >
          <span class="absolute inset-x-3 bottom-2.5 h-1 docked:narrow:inset-0 overflow-hidden rounded-full bg-white/25"
            >{@render gauge()}</span
          >
        {/key}
      </button>
    </div>
  {/if}
</section>
