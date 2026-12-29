<script lang="ts">
  import { Check, Play } from '@lucide/svelte'
  import { tick, untrack } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import Shelf from '$lib/components/Shelf.svelte'
  import { locale, t } from '$lib/i18n'
  import { platform } from '$lib/platform'
  import type { Episode, Video } from '$lib/types'
  import { app } from '$lib/state/app.svelte'
  import { episodeNumber, isSeen, isUpcoming, toVideo } from '$lib/utils/progress'

  interface Props {
    /** In order. */
    episodes: Episode[]
    /** Picture of the series, for the episodes without one. */
    background?: string
    /** Looks elsewhere for the pictures of a season, by episode id. */
    pictures: (season: number) => Promise<Record<string, string>>
    /** Id of the episode to resume. */
    current?: string
    /** What "Play" starts. */
    target?: Video
    /** Season to open first. */
    first?: number
    onselect: (video: Video) => void
    /** Season shown. */
    season?: number
  }
  let { episodes, background, pictures, current, target, first, onselect, season = $bindable() }: Props = $props()
  const uid = $props.id()

  const seasons = $derived([...new Set(episodes.map((v) => v.season))])
  untrack(() => (season ??= first ?? seasons[0]))
  const outOn = (v: Episode) =>
    isUpcoming(v) ? t('Out on {date}', { date: new Date(v.released!).toLocaleDateString(locale, { dateStyle: 'long' }) }) : ''
  let episodesEl = $state<HTMLElement>()
  // TV: some anime have a thousand episodes in one season, they arrive ahead of the selection.
  const AHEAD = 12
  let limit = $state(platform.slow ? AHEAD : Infinity)

  // It may also change from the watch order.
  $effect(() => {
    void season
    if (platform.slow) limit = AHEAD
    tick().then(() => episodesEl?.scrollTo({ left: 0 }))
  })

  const broken = new SvelteSet<string>() // addresses: Cinemeta gives one even when there is no picture
  let found = $state.raw<Record<string, string>>({})
  const asked = new Set<number>()
  $effect(() => {
    const wanted = season
    if (wanted === undefined || asked.has(wanted)) return
    if (!episodes.some((v) => v.season === wanted && (!v.thumbnail || broken.has(v.thumbnail)))) return
    asked.add(wanted)
    pictures(wanted).then((more) => (found = { ...found, ...more }))
  })
</script>

<section class="shrink-0" data-block-exit="left right">
  <Shelf class="gap-2">
    {#each seasons as s (s)}
      <button
        id="{uid}-season-{s}"
        class="btn rounded-full {s === season ? 'btn-primary' : ''}"
        aria-pressed={s === season}
        onclick={() => (season = s)}>{t('Season {season}', { season: s })}</button
      >
    {/each}
  </Shelf>
</section>
<section class="shrink-0" data-block-exit="left right">
  <Shelf bind:el={episodesEl}>
    {#each episodes.filter((v) => v.season === season).slice(0, limit) as v, i (v.id)}
      {const picture = $derived([v.thumbnail, found[v.id], background].find((src) => src && !broken.has(src)))}
      {const seen = $derived(isSeen(v.id, episodes, app.seen, current))}
      {const out = $derived(outOn(v))}
      <div class="enter w-64 shrink-0" style:--i={Math.min(i, 9)}>
        <button
          id="ep-{v.id}"
          class="tile relative block aspect-video w-full cursor-pointer overflow-hidden rounded-box bg-base-300"
          aria-label={t('Episode {episode}, {name}', { episode: episodeNumber(v), name: v.name ?? v.title ?? '' }) +
            (seen ? `, ${t('Watched')}` : '') +
            (out && `, ${out}`)}
          aria-pressed={v.id === target?.id}
          onfocus={() => (limit = Math.max(limit, i + AHEAD))}
          onclick={() => onselect(toVideo(v))}
        >
          {#if picture}<img
              src={picture}
              alt=""
              loading="lazy"
              decoding="async"
              class="size-full object-cover {app.prefs.blurUnseen && picture !== background && !seen ? 'scale-110 blur-lg' : ''}"
              onerror={() => broken.add(picture)}
            />{/if}
          {#if seen}<span class="absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-black/80"
              ><Check class="size-5" /></span
            >{/if}
          {#if v.id === target?.id}<span
              class="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-accent text-accent-content"
              ><Play class="size-3 fill-current" /></span
            >{/if}
        </button>
        <p class="mt-3 truncate text-sm font-semibold">{episodeNumber(v)}. {v.name ?? v.title}</p>
        {#if out}<p class="text-xs font-semibold text-accent">{out}</p>{/if}
        <p class="line-clamp-2 text-xs text-faint">{v.overview ?? v.description ?? ''}</p>
      </div>
    {/each}
  </Shelf>
</section>
