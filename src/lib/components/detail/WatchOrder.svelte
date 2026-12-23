<script lang="ts">
  // The seasons, movies and specials of an anime, as they came out.
  import { t } from '$lib/i18n'
  import type { AnimeEntry } from '$lib/types'
  import Shelf from '../Shelf.svelte'

  interface Props {
    order: AnimeEntry[]
    /** The one this page is about. */
    current?: AnimeEntry
    uid: string
    onopen: (entry: AnimeEntry) => void
  }
  let { order, current, uid, onopen }: Props = $props()
</script>

<section class="shrink-0" data-block-exit="left right">
  <h2 class="px-(--gutter) text-lg font-bold">{t('Watch order')}</h2>
  <Shelf>
    {#each order as entry, i (entry.id)}
      <div class="w-36 shrink-0">
        <button
          id="order-{uid}-{entry.id}"
          class="tile relative block aspect-2/3 w-full cursor-pointer overflow-hidden rounded-box bg-base-300"
          aria-label="{i + 1}. {entry.meta.name}, {entry.line}"
          aria-current={entry === current ? 'true' : undefined}
          onclick={() => onopen(entry)}
        >
          {#if entry.meta.poster}<img src={entry.meta.poster} alt="" loading="lazy" decoding="async" class="size-full object-cover" />{/if}
          <span class="absolute top-2 left-2 grid h-6 min-w-6 place-items-center rounded-full bg-black/80 px-1.5 text-xs font-semibold"
            >{i + 1}</span
          >
          {#if entry === current}<span
              class="absolute inset-x-0 bottom-0 bg-accent text-accent-content py-1 text-center text-xs font-semibold"
              >{t('You are here')}</span
            >{/if}
        </button>
        <p class="mt-3 line-clamp-2 text-sm font-semibold">{entry.meta.name}</p>
        <p class="text-xs text-white/60">{entry.line}</p>
      </div>
    {/each}
  </Shelf>
</section>
