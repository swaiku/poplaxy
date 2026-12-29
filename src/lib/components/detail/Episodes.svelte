<script lang="ts">
  import { Check, Play } from '@lucide/svelte'
  import { tick, untrack } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import Shelf from '$lib/components/Shelf.svelte'
  import { t } from '$lib/i18n'
  import { shortDate, timeLeft } from '$lib/i18n/format'
  import { platform } from '$lib/platform'
  import type { Episode, EpisodeInfo, ProgressEntry, Video } from '$lib/types'
  import { app } from '$lib/state/app.svelte'
  import { layout } from '$lib/state/layout.svelte'
  import { around, episodeNumber, isUpcoming, parts, seenAmong, toVideo } from '$lib/utils/progress'
  import { slide } from '$lib/utils/remote'

  interface Props {
    /** In order. */
    episodes: Episode[]
    /** Picture of the series, for the episodes without one. */
    background?: string
    /** Looks elsewhere for the pictures, lengths and texts of a season, by episode id. */
    details: (season: number) => Promise<Record<string, EpisodeInfo>>
    /** Usual length of an episode. */
    runtime?: string
    /** Where the viewer is in the series. */
    resume?: ProgressEntry
    /** What "Play" starts. */
    target?: Video
    onselect: (video: Video) => void
    /** Season shown. */
    season?: number
  }
  let { episodes, background, details, runtime, resume, target, onselect, season = $bindable() }: Props = $props()
  const uid = $props.id()

  const seasons = $derived([...new Set(episodes.map((v) => v.season))])
  untrack(() => (season ??= resume?.video.season ?? seasons[0]))
  const current = $derived(resume?.video.id)
  const started = $derived(resume?.pos && resume.dur > resume.pos ? resume : undefined)
  const seen = $derived(seenAmong(episodes, app.seen, current))
  const length = (v: Episode) => found[v.id]?.runtime ?? (runtime && `~${runtime}`)
  const nameOf = (v: Episode) => found[v.id]?.name ?? v.name ?? v.title ?? ''
  const label = (v: Episode) =>
    [
      t('Episode {episode}, {name}', { episode: episodeNumber(v), name: nameOf(v) }),
      seen.has(v.id) && t('Watched'),
      started?.video.id === v.id ? timeLeft(started) : length(v),
      isUpcoming(v) && t('Out on {date}', { date: shortDate(v.released) }),
    ]
      .filter(Boolean)
      .join(', ')

  // Some anime have a thousand episodes in one season.
  const PART = 50
  const FEW = 6 // on a phone, or the rest of the page would be far below
  const slices = $derived(
    parts(
      episodes.filter((v) => v.season === season),
      PART,
    ),
  )
  function placeIn(list: Episode[]) {
    const at = list.findIndex((v) => v.id === target?.id)
    return at >= 0 ? at : list.findIndex((v) => v.id === current)
  }
  // The one with the episode to play. An episode picked in the list does not move it.
  let part = $derived.by(() => {
    void current
    const all = slices
    return untrack(() =>
      Math.max(
        0,
        all.findIndex((list) => placeIn(list) >= 0),
      ),
    )
  })
  const shown = $derived(slices[part] ?? [])
  let place = $state(0) // of the episode to play, when the list was opened
  const entry = $derived(Math.max(0, placeIn(shown))) // where the remote enters the list: follows the episode picked
  let expanded = $state(false)

  let episodesEl = $state<HTMLElement>()
  // TV: the episodes arrive ahead of the selection.
  const AHEAD = 12
  let limit = $state(platform.slow ? AHEAD : Infinity)

  // The list opens on the episode to play. The season may also change from the watch order.
  $effect(() => {
    const list = shown
    void current
    untrack(() => {
      place = Math.max(0, placeIn(list))
      expanded = false
      if (platform.slow) limit = place + AHEAD
    })
    tick().then(() => {
      const card = episodesEl?.children[place] as HTMLElement | undefined
      if (card) slide(card, true)
    })
  })

  const broken = new SvelteSet<string>() // addresses: Cinemeta gives one even when there is no picture
  let found = $state.raw<Record<string, EpisodeInfo>>({})
  const asked = new Set<number>()
  $effect(() => {
    const wanted = season
    if (wanted === undefined || asked.has(wanted)) return
    asked.add(wanted)
    details(wanted).then((more) => (found = { ...found, ...more }))
  })
</script>

{#snippet picture(v: Episode)}
  {const src = $derived([v.thumbnail, found[v.id]?.picture, background].find((x) => x && !broken.has(x)))}
  {const watched = $derived(seen.has(v.id))}
  {const out = $derived(isUpcoming(v))}
  {#if src}<img
      {src}
      alt=""
      loading="lazy"
      decoding="async"
      class="size-full object-cover {watched ? 'opacity-35' : out ? 'opacity-60' : ''} {app.prefs.blurUnseen &&
      src !== background &&
      !watched
        ? 'scale-110 blur-lg'
        : ''}"
      onerror={() => broken.add(src)}
    />{/if}
  {#if v.id === target?.id}<span class="absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-accent text-accent-content"
      ><Play class="size-3 fill-current" /></span
    >{:else if watched}<span class="absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-black/80"
      ><Check class="size-5" /></span
    >{:else if out}<span class="absolute top-0 left-3 rounded-b-lg bg-accent px-2.5 py-1 text-xs font-semibold text-accent-content"
      >{shortDate(v.released)}</span
    >{/if}
  {#if started?.video.id === v.id}<span
      class="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-linear-to-t from-black/90 to-transparent px-3 pt-8 pb-2 text-xs whitespace-nowrap"
      ><progress class="progress progress-accent h-1 flex-1" value={started.pos} max={started.dur}></progress>{timeLeft(started)}</span
    >{:else if length(v)}<span class="absolute right-2 bottom-2 rounded-md bg-black/80 px-1.5 py-0.5 text-xs font-medium">{length(v)}</span
    >{/if}
{/snippet}
{#snippet text(v: Episode)}
  <span class="block truncate text-xs text-faint"
    >{[t('Episode {episode}', { episode: episodeNumber(v) }), !isUpcoming(v) && shortDate(v.released)].filter(Boolean).join(' · ')}</span
  >
  <span class="block truncate font-semibold {seen.has(v.id) ? 'text-faint' : ''}">{nameOf(v)}</span>
  <span class="mt-0.5 line-clamp-2 text-xs text-faint">{found[v.id]?.overview ?? v.overview ?? v.description ?? ''}</span>
{/snippet}

<section class="shrink-0" data-block-exit="left right">
  <Shelf class="gap-2">
    {#each seasons as s (s)}
      {const all = $derived(episodes.filter((v) => v.season === s))}
      {const count = $derived(all.filter((v) => seen.has(v.id)).length)}
      <button
        id="{uid}-season-{s}"
        class="btn rounded-full {s === season ? 'btn-primary' : ''}"
        aria-pressed={s === season}
        data-entry={s === season || undefined}
        onclick={() => (season = s)}
        >{t('Season {season}', { season: s })}{#if count === all.length}{@render done()}{:else if count}<span class="font-medium opacity-60"
            >{count}/{all.length}</span
          >{/if}</button
      >
    {/each}
  </Shelf>
</section>
{#snippet done()}<Check class="size-3.5 opacity-60" role="img" aria-label={t('Watched')} />{/snippet}
{#if slices.length > 1}
  <section class="-mt-4 -mb-2 shrink-0" data-block-exit="left right">
    <Shelf class="gap-2">
      {#each slices as slice, i (i)}
        {const first = $derived(episodeNumber(slice[0]))}
        {const last = $derived(episodeNumber(slice.at(-1)!))}
        <button
          id="{uid}-part-{i}"
          class="btn rounded-full {i === part ? 'btn-primary' : ''}"
          aria-pressed={i === part}
          data-entry={i === part || undefined}
          aria-label={t('Episodes {first} to {last}', { first, last })}
          onclick={() => (part = i)}
          >{first}–{last}{#if slice.every((v) => seen.has(v.id))}{@render done()}{/if}</button
        >
      {/each}
    </Shelf>
  </section>
{/if}
{#if layout.docked}
  <section class="flex max-w-2xl shrink-0 flex-col gap-1 px-[calc(var(--gutter)-0.5rem)]">
    {#each expanded ? shown : around(shown, place, FEW) as v (v.id)}
      <button
        id="ep-{v.id}"
        class="tile grid cursor-pointer grid-cols-[8.5rem_1fr] gap-3 rounded-box p-2 text-left {v.id === target?.id ? 'bg-white/10' : ''}"
        aria-label={label(v)}
        aria-pressed={v.id === target?.id}
        onclick={() => onselect(toVideo(v))}
      >
        <span class="relative block aspect-video self-start overflow-hidden rounded-lg bg-base-300">{@render picture(v)}</span>
        <span class="min-w-0">{@render text(v)}</span>
      </button>
    {/each}
    {#if shown.length > FEW}<button id="{uid}-all" class="btn mt-2 self-center" onclick={() => (expanded = !expanded)}
        >{expanded ? t('Show fewer') : t('Show all {count} episodes', { count: shown.length })}</button
      >{/if}
  </section>
{:else}
  <section class="shrink-0" data-block-exit="left right">
    <Shelf bind:el={episodesEl}>
      {#each shown.slice(0, limit) as v, i (v.id)}
        <div class="enter w-68 shrink-0" style:--i={Math.min(i, 9)}>
          <button
            id="ep-{v.id}"
            class="tile relative mb-3 block aspect-video w-full cursor-pointer overflow-hidden rounded-box bg-base-300"
            aria-label={label(v)}
            aria-pressed={v.id === target?.id}
            data-entry={i === entry || undefined}
            onfocus={() => (limit = Math.max(limit, i + AHEAD))}
            onclick={() => onselect(toVideo(v))}>{@render picture(v)}</button
          >
          {@render text(v)}
        </div>
      {/each}
    </Shelf>
  </section>
{/if}
