<script lang="ts">
  import { t } from '$lib/i18n'
  import { dayFromNow, episodeTag } from '$lib/i18n/format'
  import type { AnimeEntry, AnimeInfo, EpisodeInfo, Meta, PageProps, Person, StreamResult, TitleInfo, Video } from '$lib/types'
  import { tick, untrack } from 'svelte'
  import { ChevronDown } from '@lucide/svelte'
  import { fetchCharacters } from '$lib/state/anilist'
  import { app, toast } from '$lib/state/app.svelte'
  import {
    catalogs,
    fetchAnime,
    fetchCredits,
    fetchEpisodes,
    fetchExtras,
    fetchMeta,
    fetchStreams,
    fetchTrailers,
    rowOf,
  } from '$lib/state/catalog'
  import { openTab, push } from '$lib/state/navigation'
  import { openTrailer, platform } from '$lib/platform'
  import { play, refreshTitle } from '$lib/state/playback'
  import { simklPage } from '$lib/state/simkl.svelte'
  import { pick } from '$lib/player/streams'
  import { faces, isAnimeId, trailer } from '$lib/utils/protocol'
  import { firstVideo, renamed, seasonOrder, toVideo, upcoming } from '$lib/utils/progress'
  import { focus, focusIfLost, leaving } from '$lib/utils/remote'
  import Rate from '$lib/components/detail/Rate.svelte'
  import Actions from '$lib/components/detail/Actions.svelte'
  import SourceStatus from '$lib/components/detail/SourceStatus.svelte'
  import About from '$lib/components/detail/About.svelte'
  import Cast from '$lib/components/detail/Cast.svelte'
  import WatchOrder from '$lib/components/detail/WatchOrder.svelte'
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
  const target = $derived(picked ?? ((isSeries && !resume?.waiting && resume?.video) || firstVideo(meta)))
  const started = $derived(!!resume?.pos && resume.video.id === target?.id)

  // The page is complete with the addons alone: these two only add to it, when there is a key.
  let extras = $state.raw<TitleInfo>({})
  let infos = $state.raw<Record<string, EpisodeInfo>>({}) // of the episodes shown so far
  let answered = $state(false) // by MDBList, which may have titles to recommend
  fetchExtras(preview).then((found) => ((extras = found), (answered = true)))
  let credits = $state.raw<TitleInfo>({})
  fetchCredits(preview).then((found) => (credits = found))
  let anime = $state.raw<AnimeInfo>()
  let season = $state<number>() // shown in the list of episodes
  const order = $derived(anime && anime.order.length > 1 ? anime.order : [])
  const here = $derived(order.find((e) => (e.season ? e.season === season : e.id === anime?.current)))
  // Those of the season shown. The previous ones stay until the new ones arrive.
  let characters = $state.raw<Person[]>([])
  const played = $derived(here?.id ?? anime?.current)
  $effect(() => {
    const id = played
    if (id) fetchCharacters(id).then((found) => id === played && (characters = found))
  })
  const coming = $derived(isSeries ? upcoming(meta) : undefined)
  const status = $derived(
    anime?.state ??
      (coming
        ? t('Ongoing · {episode} {when}', { episode: episodeTag(toVideo(coming)), when: dayFromNow(Date.parse(coming.released!)) })
        : isSeries
          ? { Ended: t('Finished'), Continuing: t('Ongoing') }[meta.status ?? '']
          : undefined),
  )
  // A season of this page is already in its list of episodes; the rest has its own.
  function openEntry(entry: AnimeEntry) {
    if (!entry.season || !episodes.some((v) => v.season === entry.season)) return entry !== here && push('detail', { preview: entry.meta })
    season = entry.season
    const first = episodes.find((v) => v.season === season)
    if (first) select(toVideo(first))
  }
  const full = $derived<Meta>({
    ...meta,
    // Anime databases do not agree on the language: the name stays the one that was picked.
    name: credits.name ?? ((isAnimeId(meta.id) && preview.name) || meta.name),
    genres: anime?.genres.length ? anime.genres : (credits.genres ?? meta.genres ?? meta.genre),
    description: credits.description ?? extras.description ?? meta.description,
    runtime: meta.runtime ?? extras.runtime ?? credits.runtime,
    country: meta.country ?? extras.country ?? credits.country,
    awards: meta.awards ?? extras.awards,
    videos: meta.videos?.map((v) => renamed(v, infos)), // the player names the next ones
  })
  const cast = $derived(credits.cast?.length ? credits.cast : faces(meta))
  // Both know the same series, MDBList also knows the universes.
  const sagas = $derived(extras.sagas?.length ? extras.sagas : (credits.sagas ?? []))
  const recommended = $derived(
    extras.recommended?.length ? rowOf(t('More like this'), `recommended|${preview.id}`, extras.recommended) : undefined,
  )

  const genre = $derived(full.genres?.[0])
  const similar = $derived(genre ? catalogs(anime ? 'anime' : meta.type, { genre })[0] : undefined)

  fetchMeta(preview.type, preview.id).then((m) => {
    if (m) meta = m
    loading = false
    refreshTitle(meta)
    fetchAnime(meta).then((found) => (anime = found))
  })

  // Played in the app when an addon gives a direct link, otherwise by YouTube.
  let trailers = $state.raw<string[]>([])
  let given = $state<string>() // by a trailer addon, in the language chosen there
  const youtube = $derived(given ?? trailer(meta))
  fetchTrailers(preview.type, preview.id).then((found) => (trailers = found))
  function showTrailer() {
    if (trailers.length) push('player', { meta: $state.snapshot(meta), video: { id: '' }, stream: { url: trailers[0] }, trailers })
    else if (youtube) openTrailer(youtube)
  }

  // The sources are asked for as soon as the page opens: "Play" starts without waiting.
  const pending = new Map<string, Promise<StreamResult>>()
  function streams(video: Video) {
    const request = pending.get(video.id) ?? fetchStreams(meta.type, video.id, (id) => (given = id))
    pending.set(video.id, request)
    return request
  }
  let found = $state.raw<StreamResult>() // sources of what "Play" would start
  let helpless = $state(false) // no addon gives videos: kept while another episode is looked for
  $effect(() => {
    if (loading || !target) return
    const id = target.id
    found = undefined
    streams(target).then((r) => {
      if (target?.id !== id) return
      found = r
      helpless = !r.asked && !r.streams.length && !r.links.length
      tick().then(focusIfLost) // the "Sources" button may be gone
    })
  })
  const chosen = $derived(found && pick(found.streams, resume?.source))

  const named = (video: Video) => renamed(video, infos)
  async function start(video: Video, from?: number) {
    if (busy) return
    busy = true
    const { streams: list, links, skipped, asked } = await streams(video)
    busy = false
    const stream = pick(list, resume?.source)
    if (stream) return play($state.snapshot(full), $state.snapshot(named(video)), stream, from)
    if (links.length) return push('sources', { meta: full, video: named(video), request: streams(video) })
    pending.delete(video.id)
    if (skipped)
      toast(t('{count} source found, but without a direct link|{count} sources found, but none with a direct link', { count: skipped }))
    else toast(asked ? t('No source found for this title') : t('None of your addons has a video for this title.'))
  }

  function addAddon() {
    sessionStorage.setItem('settings', 'addons')
    openTab('settings', {})
  }

  // The episode becomes the one "Play" starts, and the selection goes there.
  function select(video: Video) {
    picked = video
    focus(playButton)
  }
</script>

<Backdrop src={meta.background ?? meta.poster} hidden={below} tints />
<div bind:clientHeight={page} class="vt-content scroller absolute inset-0 flex flex-col gap-6 pb-12">
  <!-- First screen: it does not move while the selection stays in it, unless the window is too small for it. -->
  <div
    {@attach leaving((v) => (below = v))}
    bind:offsetHeight={first}
    data-snap={snap(first)}
    class="flex min-h-dvh touch:min-h-full shrink-0 flex-col pt-4 docked:pt-18 pb-3"
  >
    <div class="flex flex-1 flex-col justify-end gap-4 px-(--gutter) pb-2">
      <Title meta={full} ratings={extras.ratings} age={extras.age} state={status} simkl={platform.pointer ? simklPage(meta.id) : undefined}
        ><Rate meta={full} /></Title
      >
      <Actions
        {meta}
        {full}
        {target}
        {started}
        {loading}
        {busy}
        onaddon={helpless ? addAddon : undefined}
        bind:playButton
        onplay={(from) => target && start(target, from)}
        onsources={() => target && push('sources', { meta: full, video: named(target), request: streams(target) })}
        ontrailer={trailers.length || youtube ? showTrailer : undefined}
      />
      <SourceStatus {found} {chosen} missing={!target && !loading} />
    </div>

    {#if isSeries && episodes.length}<Episodes
        {resume}
        {episodes}
        details={(n) => fetchEpisodes(meta, n).then((more) => ((infos = { ...infos, ...more }), more))}
        runtime={full.runtime}
        background={meta.background?.replace('metahub.space/background/medium/', 'metahub.space/background/small/')}
        {target}
        bind:season
        onselect={select}
      />{/if}

    {#if !loading}
      <!-- The remote goes straight down into the section (tabindex -1). -->
      <button
        tabindex="-1"
        class="mt-4 flex cursor-pointer items-center gap-2 self-center rounded-field px-4 py-1.5 text-sm font-semibold text-soft"
        onclick={() => aboutEl?.scrollIntoView({ behavior: 'smooth' })}>{t('About')}<ChevronDown class="size-5" /></button
      >
    {/if}
  </div>

  {#if !loading}
    <div bind:this={aboutEl} bind:offsetHeight={second} data-snap={snap(second)} class="flex shrink-0 flex-col gap-6">
      <About meta={full} ratings={extras.ratings} tagline={credits.tagline ?? meta.tagline} faces={!!cast.length} />
      {#if order.length}<WatchOrder {order} current={here} uid={meta.id} onopen={openEntry} />{/if}
      {#if characters.length}{#key characters}<Cast cast={characters} uid={meta.id} title={t('Characters')} />{/key}
      {:else if cast.length}<Cast {cast} uid={meta.id} />{/if}
    </div>
    {#if !order.length}{#each sagas as saga (saga.url)}<Row catalog={saga} without={meta.id} class="h-68 shrink-0" hideEmpty />{/each}{/if}
  {/if}
  {#if !loading && recommended}<Row catalog={recommended} without={meta.id} class="h-68 shrink-0" />
  {:else if !loading && answered && similar}
    <!-- A row only loads once, and the genre may change when TMDB answers. -->
    {#key similar.url}<Row
        catalog={{ ...similar, title: t('More like this · {genre}', { genre: t(genre ?? '') }) }}
        without={meta.id}
        class="h-68 shrink-0"
        hideEmpty
      />{/key}
  {/if}
</div>
