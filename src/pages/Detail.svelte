<script lang="ts">
  import { t } from '$lib/i18n'
  import type { Meta, PageProps, Ratings, StreamResult, Video } from '$lib/types'
  import { untrack } from 'svelte'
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
  import { firstVideo, seasonOrder } from '$lib/utils/progress'
  import { focus, leaving } from '$lib/utils/remote'
  import About from '$lib/components/detail/About.svelte'
  import Episodes from '$lib/components/detail/Episodes.svelte'
  import Backdrop from '$lib/components/Backdrop.svelte'
  import Row from '$lib/components/Row.svelte'
  import Title from '$lib/components/Title.svelte'
  const props: PageProps['detail'] = $props()
  const preview = untrack(() => props.preview) // a details page never changes title

  let meta = $state.raw<Meta>(preview)
  let loading = $state(true)
  let busy = $state(false)
  let playButton = $state<HTMLElement>()
  let aboutEl = $state<HTMLElement>()
  let below = $state(false) // scrolled below the first screen
  let page = $state(0)
  let first = $state(0)
  let second = $state(0)
  const snap = (height: number) => (height <= page + 1 ? 'start' : undefined) // aligned to the top if it fits on screen

  const isSeries = $derived(meta.type === 'series')
  const episodes = $derived(seasonOrder(meta.videos ?? []))
  const resume = $derived(app.progress.find((e) => e.meta.id === meta.id))
  let picked = $state.raw<Video>() // episode chosen in the list
  const target = $derived(picked ?? ((isSeries && resume?.video) || firstVideo(meta)))
  const started = $derived(!!resume?.pos && resume.video.id === target?.id)

  let ratings = $state.raw<Ratings>({})
  fetchRatings(preview).then((found) => (ratings = found))

  const genre = $derived([meta.genres ?? meta.genre ?? []].flat()[0])
  const similar = $derived(genre ? catalogs(meta.type, { genre })[0] : undefined)

  fetchMeta(preview.type, preview.id).then((m) => {
    if (m) meta = m
    loading = false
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

  // The episode becomes the one "Play" starts, and the selection goes there.
  function select(video: Video) {
    picked = video
    focus(playButton)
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
        <button
          bind:this={playButton}
          id="play-{meta.id}"
          data-first
          class="btn btn-lg"
          aria-busy={busy}
          onclick={() => target && start(target)}
        >
          {#if busy || loading}<span class="loading loading-spinner"></span>{:else}<Play class="size-5 fill-current" />{/if}
          {started ? t('Resume') : t('Play')}{isSeries && target ? ` ${episodeTag(target)}` : ''}
        </button>
        {#if started}<button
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

    {#if isSeries && episodes.length}<Episodes {episodes} {target} first={resume?.video.season} onselect={select} />{/if}

    {#if !loading}
      <!-- The remote goes straight down into the section (tabindex -1). -->
      <button
        tabindex="-1"
        class="mt-4 flex cursor-pointer items-center gap-2 self-center rounded-full px-4 py-1.5 text-sm font-semibold text-white/80"
        onclick={() => aboutEl?.scrollIntoView({ behavior: 'smooth' })}
        >{t('About')}<ChevronDown class="size-5 motion-safe:not-tv:animate-bounce" /></button
      >
    {/if}
  </div>

  {#if !loading}
    <div bind:this={aboutEl} bind:offsetHeight={second} data-snap={snap(second)} class="shrink-0"><About {meta} /></div>
  {/if}
  {#if !loading && similar}<Row
      catalog={{ ...similar, title: t('More like this · {genre}', { genre }) }}
      without={meta.id}
      class="h-68 shrink-0"
      hideEmpty
    />{/if}
</div>
