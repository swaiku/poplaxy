<script lang="ts">
  import { locale, t } from '$lib/i18n'
  import type { Meta, PageProps, Ratings, StreamResult, Video } from '$lib/types'
  import { tick, untrack } from 'svelte'
  import { Play, List, RotateCcw, Clapperboard, ChevronDown } from '@lucide/svelte'
  import { app, toast } from '$lib/state/app.svelte'
  import { catalogs, fetchMeta, fetchRatings, fetchStreams, fetchTrailers } from '$lib/state/catalog'
  import { push } from '$lib/state/navigation'
  import { openTrailer } from '$lib/platform'
  import { play } from '$lib/state/playback'
  import { episodeTag } from '$lib/i18n/format'
  import { pick } from '$lib/player/streams'
  import SourceLine from '$lib/components/SourceLine.svelte'
  import { trailer } from '$lib/utils/protocol'
  import { episodeNumber, firstVideo, seasonOrder, toVideo } from '$lib/utils/progress'
  import { focus, leaving } from '$lib/utils/remote'
  import Shelf from '$lib/components/Shelf.svelte'
  import Backdrop from '$lib/components/Backdrop.svelte'
  import Row from '$lib/components/Row.svelte'
  import Title from '$lib/components/Title.svelte'
  const props: PageProps['detail'] = $props()
  const preview = untrack(() => props.preview) // a details page never changes title

  let meta = $state.raw<Meta>(preview)
  let loading = $state(true)
  let season = $state<number>()
  let busy = $state(false)
  let episodesEl = $state<HTMLElement>()
  let aboutEl = $state<HTMLElement>()
  let below = $state(false) // scrolled below the first screen
  let page = $state(0)
  let first = $state(0)
  let second = $state(0)
  const snap = (height: number) => (height <= page + 1 ? 'start' : undefined) // aligned to the top if it fits on screen

  const isSeries = $derived(meta.type === 'series')
  const episodes = $derived(seasonOrder(meta.videos ?? []))
  const seasons = $derived([...new Set(episodes.map((v) => v.season))])
  const resume = $derived(app.progress.find((e) => e.meta.id === meta.id))
  const target = $derived((isSeries && resume?.video) || firstVideo(meta))

  let ratings = $state.raw<Ratings>({})
  fetchRatings(preview).then((found) => (ratings = found))

  const list = (x?: string | string[]) => [x ?? []].flat().filter(Boolean)
  const date = (d = '') => (Date.parse(d) ? new Date(d).toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' }) : '')
  const people = $derived(
    [
      { role: 'director', label: t('Directed by'), names: list(meta.director) },
      { role: 'writer', label: t('Written by'), names: list(meta.writer) },
      { role: 'cast', label: t('Cast'), names: list(meta.cast) },
    ].filter((x) => x.names.length),
  )
  const facts = $derived(
    [
      [t('Genres'), list(meta.genres ?? meta.genre).join(', ')],
      [isSeries ? t('First aired') : t('Released'), date(meta.released)],
      [t('Status'), meta.status === 'Ended' ? t('Ended') : meta.status === 'Continuing' ? t('Ongoing') : ''],
      [
        t('Seasons'),
        isSeries && seasons.length ? t('{seasons} ({episodes} episodes)', { seasons: seasons.length, episodes: episodes.length }) : '',
      ],
      [t('Runtime'), meta.runtime],
      [t('Country'), meta.country],
      [t('Language'), meta.language],
      [t('Awards'), meta.awards],
    ].filter(([, value]) => value),
  )
  const about = $derived(!loading && facts.length + people.length > 0)
  const genre = $derived(list(meta.genres ?? meta.genre)[0])
  const similar = $derived(genre ? catalogs(meta.type, { genre })[0] : undefined)

  fetchMeta(preview.type, preview.id).then((m) => {
    if (m) meta = m
    loading = false
    season = resume?.video.season ?? seasons[0]
  })

  // Played in the app when an addon gives a direct link, otherwise by YouTube.
  let trailers = $state.raw<string[]>([])
  const youtube = $derived(trailer(meta))
  fetchTrailers(preview.type, preview.id).then((found) => (trailers = found))
  function showTrailer() {
    if (trailers.length) push('player', { meta: $state.snapshot(meta), video: { id: '' }, stream: { url: trailers[0] }, trailers })
    else if (youtube) openTrailer(youtube)
  }

  // The sources are asked for as soon as the page opens: "Play" starts without waiting.
  const pending = new Map<string, Promise<StreamResult>>()
  function streams(video: Video) {
    const request = pending.get(video.id) ?? fetchStreams(meta.type, video.id)
    pending.set(video.id, request)
    return request
  }
  let found = $state.raw<StreamResult>() // sources of what "Play" would start
  $effect(() => {
    if (loading || !target) return
    const id = target.id
    found = undefined
    streams(target).then((r) => target?.id === id && (found = r))
  })
  const chosen = $derived(found && pick(found.streams, resume?.source))

  async function start(video: Video, from?: number) {
    if (busy) return
    busy = true
    const { streams: list, skipped, asked } = await streams(video)
    busy = false
    const stream = pick(list, resume?.source)
    if (stream) return play($state.snapshot(meta), $state.snapshot(video), stream, from)
    pending.delete(video.id)
    if (skipped) toast(t('{count} source(s) found, but none with a direct link', { count: skipped }))
    else toast(asked ? t('No source found for this title') : t('No addon provides a video for this title. Add one in the settings.'))
  }

  async function pickSeason(s: number) {
    season = s
    await tick()
    episodesEl?.scrollTo({ left: 0 })
  }
  async function showEpisodes() {
    await tick()
    focus(episodesEl?.querySelector('button'))
  }
</script>

<Backdrop src={meta.background ?? meta.poster} hidden={below} />
<div bind:clientHeight={page} class="vt-content scroller absolute inset-0 flex flex-col gap-6 pb-12">
  <!-- First screen: it does not move while the selection stays in it, unless the window is too small for it. -->
  <div
    {@attach leaving((v) => (below = v))}
    bind:offsetHeight={first}
    data-snap={snap(first)}
    class="flex min-h-dvh shrink-0 flex-col pt-8 pb-3"
  >
    <div class="flex flex-1 flex-col justify-end gap-4 px-(--gutter) pb-2">
      <Title {meta} {ratings} />
      <div class="flex flex-wrap gap-3">
        <button id="play-{meta.id}" data-first class="btn btn-lg" aria-busy={busy} onclick={() => target && start(target)}>
          {#if busy || loading}<span class="loading loading-spinner"></span>{:else}<Play class="size-5 fill-current" />{/if}
          {resume?.pos ? t('Resume') : t('Play')}{isSeries && target ? ` ${episodeTag(target)}` : ''}
        </button>
        {#if resume?.pos}<button
            id="restart-{meta.id}"
            class="btn btn-lg btn-circle"
            aria-label={t('Start over')}
            title={t('Start over')}
            onclick={() => target && start(target, 0)}><RotateCcw class="size-5" /></button
          >{/if}
        {#if target}
          <button
            id="sources-{meta.id}"
            class="btn btn-lg"
            onclick={() => push('sources', { meta, video: target, request: streams(target) })}><List class="size-5" />{t('Sources')}</button
          >
        {/if}
        {#if trailers.length || youtube}<button id="trailer-{meta.id}" class="btn btn-lg" onclick={showTrailer}
            ><Clapperboard class="size-5" />{t('Trailer')}</button
          >{/if}
        {#if isSeries && episodes.length}<button id="eps-{meta.id}" class="btn btn-lg" onclick={showEpisodes}>{t('Episodes')}</button>{/if}
      </div>
      <p class="flex h-6 min-w-0 items-center gap-2 text-sm text-white/60" role="status">
        {#if !target && !loading}
          {t('No episode yet')}
        {:else if !found}
          <span class="loading loading-dots loading-sm"></span> {t('Looking for a source')}
        {:else if chosen}
          <SourceLine stream={chosen} />
          {#if found.streams.length > 1}<span class="shrink-0">{t('+{count} more', { count: found.streams.length - 1 })}</span>{/if}
        {:else}
          {found.skipped
            ? t('No direct link ({count} source(s) left out)', { count: found.skipped })
            : found.asked
              ? t('No source found')
              : t('No video addon for this title')}
        {/if}
      </p>
    </div>

    {#if isSeries && seasons.length}
      <section class="shrink-0" data-block-exit="left right">
        <Shelf class="gap-2">
          {#each seasons as s (s)}
            <button
              id="season-{meta.id}-{s}"
              class="btn btn-sm {s === season ? 'btn-primary' : ''}"
              aria-pressed={s === season}
              onclick={() => pickSeason(s)}>{t('Season {season}', { season: s })}</button
            >
          {/each}
        </Shelf>
      </section>
      <section class="shrink-0" data-block-exit="left right">
        <Shelf bind:el={episodesEl}>
          {#each episodes.filter((v) => v.season === season) as v, i (v.id)}
            <div class="enter w-64 shrink-0" style="--i:{Math.min(i, 9)}">
              <button
                id="ep-{v.id}"
                class="tile relative block aspect-video w-full cursor-pointer overflow-hidden rounded-box bg-base-300"
                aria-label={t('Episode {episode}, {name}', { episode: episodeNumber(v), name: v.name ?? v.title ?? '' })}
                onclick={() => start(toVideo(v))}
              >
                {#if v.thumbnail}<img
                    src={v.thumbnail}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    class="size-full object-cover"
                    onerror={(e) => e.currentTarget.remove()}
                  />{/if}
              </button>
              <p class="mt-3 truncate text-sm font-semibold">{episodeNumber(v)}. {v.name ?? v.title}</p>
              <p class="line-clamp-2 text-xs text-white/60">{v.overview ?? v.description ?? ''}</p>
            </div>
          {/each}
        </Shelf>
      </section>
    {/if}

    {#if about}
      <!-- The remote goes straight down into the section (tabindex -1). -->
      <button
        tabindex="-1"
        class="mt-4 flex cursor-pointer items-center gap-2 self-center rounded-full px-4 py-1.5 text-sm font-semibold text-white/80"
        onclick={() => aboutEl?.scrollIntoView({ behavior: 'smooth' })}
        >{t('About')}<ChevronDown class="size-5 motion-safe:not-tv:animate-bounce" /></button
      >
    {/if}
  </div>

  {#if about}
    <section
      bind:this={aboutEl}
      bind:offsetHeight={second}
      data-snap={snap(second)}
      class="flex shrink-0 gap-12 px-(--gutter) pt-20 narrow:flex-col narrow:gap-6"
      aria-labelledby="about-{meta.id}"
    >
      <div class="flex min-w-0 flex-1 flex-col gap-5">
        <h2 id="about-{meta.id}" class="text-lg font-bold">{t('About')}</h2>
        <!-- At the top of the page, the description is cut to three lines. -->
        {#if (meta.description?.length ?? 0) > 240}<p class="max-w-3xl text-white/80">{meta.description}</p>{/if}
        {#each people as { role, label, names } (role)}
          <div>
            <h3 class="mb-2 text-sm text-white/60">{label}</h3>
            <div class="flex flex-wrap gap-2" data-block-exit="left right">
              {#each names as name, i (i)}<button
                  id="who-{meta.id}-{role}-{i}"
                  class="btn btn-sm"
                  aria-label={t('Search titles with {name}', { name })}
                  onclick={() => push('search', { query: name })}>{name}</button
                >{/each}
            </div>
          </div>
        {/each}
      </div>
      <dl class="w-88 shrink-0 self-start rounded-box bg-base-200 px-5 text-sm narrow:w-full">
        {#each facts as [label, value] (label)}
          <div class="flex justify-between gap-6 border-b border-white/10 py-3 last:border-0">
            <dt class="shrink-0 text-white/60">{label}</dt>
            <dd class="text-right">{value}</dd>
          </div>
        {/each}
      </dl>
    </section>
  {/if}
  {#if !loading && similar}<Row
      catalog={{ ...similar, title: t('More like this · {genre}', { genre }) }}
      without={meta.id}
      class="h-68 shrink-0"
      hideEmpty
    />{/if}
</div>
