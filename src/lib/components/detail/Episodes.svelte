<script lang="ts">
  import { Play } from '@lucide/svelte'
  import { tick, untrack } from 'svelte'
  import Shelf from '$lib/components/Shelf.svelte'
  import { t } from '$lib/i18n'
  import type { Episode, Video } from '$lib/types'
  import { episodeNumber, toVideo } from '$lib/utils/progress'

  interface Props {
    /** In order. */
    episodes: Episode[]
    /** What "Play" starts. */
    target?: Video
    /** Season to open first. */
    first?: number
    onselect: (video: Video) => void
  }
  let { episodes, target, first, onselect }: Props = $props()
  const uid = $props.id()

  const seasons = $derived([...new Set(episodes.map((v) => v.season))])
  let season = $state(untrack(() => first ?? seasons[0]))
  let episodesEl = $state<HTMLElement>()

  async function show(s: number) {
    season = s
    await tick()
    episodesEl?.scrollTo({ left: 0 })
  }
</script>

<section class="shrink-0" data-block-exit="left right">
  <Shelf class="gap-2">
    {#each seasons as s (s)}
      <button
        id="{uid}-season-{s}"
        class="btn btn-sm {s === season ? 'btn-primary' : ''}"
        aria-pressed={s === season}
        onclick={() => show(s)}>{t('Season {season}', { season: s })}</button
      >
    {/each}
  </Shelf>
</section>
<section class="shrink-0" data-block-exit="left right">
  <Shelf bind:el={episodesEl}>
    {#each episodes.filter((v) => v.season === season) as v, i (v.id)}
      <div class="enter w-64 shrink-0" style:--i={Math.min(i, 9)}>
        <button
          id="ep-{v.id}"
          class="tile relative block aspect-video w-full cursor-pointer overflow-hidden rounded-box bg-base-300"
          aria-label={t('Episode {episode}, {name}', { episode: episodeNumber(v), name: v.name ?? v.title ?? '' })}
          aria-pressed={v.id === target?.id}
          onclick={() => onselect(toVideo(v))}
        >
          {#if v.thumbnail}<img
              src={v.thumbnail}
              alt=""
              loading="lazy"
              decoding="async"
              class="size-full object-cover"
              onerror={(e) => e.currentTarget.remove()}
            />{/if}
          {#if v.id === target?.id}<span class="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-accent"
              ><Play class="size-3 fill-current" /></span
            >{/if}
        </button>
        <p class="mt-3 truncate text-sm font-semibold">{episodeNumber(v)}. {v.name ?? v.title}</p>
        <p class="line-clamp-2 text-xs text-white/60">{v.overview ?? v.description ?? ''}</p>
      </div>
    {/each}
  </Shelf>
</section>
