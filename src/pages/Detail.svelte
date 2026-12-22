<script>
  import { tick } from 'svelte'
  import { Play, List, RotateCcw } from '@lucide/svelte'
  import { app, fetchMeta, fetchStreams, play, push, toast } from '../lib/store.svelte.js'
  import { pick } from '../lib/streams.js'
  import SourceLine from '../SourceLine.svelte'
  import { seasonOrder } from '../lib/progress.js'
  import { focus } from '../lib/remote.js'
  import Shelf from '../Shelf.svelte'
  import Backdrop from '../Backdrop.svelte'
  import Title from '../Title.svelte'
  let { preview } = $props()

  let meta = $state.raw(preview)
  let loading = $state(true)
  let season = $state()
  let busy = $state(false)
  let episodesEl = $state()

  const isSeries = $derived(meta.type === 'series')
  const episodes = $derived(seasonOrder(meta.videos ?? []))
  const seasons = $derived([...new Set(episodes.map((v) => v.season))])
  const resume = $derived(app.progress.find((e) => e.meta.id === meta.id))
  const movie = $derived({ id: meta.behaviorHints?.defaultVideoId ?? meta.id })
  const target = $derived(!isSeries ? movie : (resume?.video ?? (episodes[0] && toVideo(episodes[0]))))

  const toVideo = (v) => ({ id: v.id, season: v.season, episode: v.episode ?? v.number, name: v.name ?? v.title })

  fetchMeta(preview.type, preview.id).then((m) => {
    if (m) meta = m
    loading = false
    season = resume?.video.season ?? seasons[0]
  })

  // Les sources sont demandées dès l'ouverture de la fiche : « Lire » démarre sans attendre.
  const pending = new Map()
  function streams(video) {
    if (!pending.has(video.id)) pending.set(video.id, fetchStreams(meta.type, video.id))
    return pending.get(video.id)
  }
  let found = $state.raw() // sources de l'élément que lancerait « Lire »
  $effect(() => {
    if (loading || !target) return
    const id = target.id
    found = undefined
    streams(target).then((r) => target?.id === id && (found = r))
  })
  const chosen = $derived(found && pick(found.streams, resume?.source))

  async function start(video, from) {
    if (busy) return
    busy = true
    const { streams: list, skipped, asked } = await streams(video)
    busy = false
    if (list[0]) return play($state.snapshot(meta), $state.snapshot(video), pick(list, resume?.source), from)
    pending.delete(video.id)
    if (skipped) toast(`${skipped} source(s) trouvée(s), mais aucune en lien direct`)
    else toast(asked ? 'Aucune source trouvée pour ce titre' : 'Aucune extension ne fournit de vidéo pour ce titre. Ajoutes-en une dans Extensions.')
  }

  async function pickSeason(s) {
    season = s
    await tick()
    episodesEl?.scrollTo({ left: 0 })
  }
  async function showEpisodes() {
    await tick()
    focus(episodesEl?.querySelector('button'))
  }
</script>

<Backdrop src={meta.background ?? meta.poster} />
<div class="vt-content scroller absolute inset-0 flex flex-col gap-6 py-12">
  <div class="flex shrink-0 flex-col justify-end gap-4 px-(--gutter) {isSeries ? 'h-92 short:h-68' : 'h-132 short:h-76'}">
    <Title {meta} />
    {#if meta.cast?.length}<p class="text-sm text-white/60">Avec {meta.cast.slice(0, 4).join(', ')}</p>{/if}
    <div class="flex flex-wrap gap-3">
      <button id="play-{meta.id}" data-first class="btn btn-lg" aria-busy={busy} onclick={() => target && start(target)}>
        {#if busy || loading}<span class="loading loading-spinner"></span>{:else}<Play class="size-5 fill-current" />{/if}
        {resume?.pos ? 'Reprendre' : 'Lire'}{isSeries && target ? ` S${target.season} É${target.episode}` : ''}
      </button>
      {#if resume?.pos}<button id="restart-{meta.id}" class="btn btn-lg btn-circle" aria-label="Recommencer du début" title="Recommencer du début" onclick={() => start(target, 0)}><RotateCcw class="size-5" /></button>{/if}
      {#if target}
        <button id="sources-{meta.id}" class="btn btn-lg" onclick={() => push('sources', { meta, video: target, request: streams(target) })}><List class="size-5" />Sources</button>
      {/if}
      {#if isSeries && episodes.length}<button id="eps-{meta.id}" class="btn btn-lg" onclick={showEpisodes}>Épisodes</button>{/if}
    </div>
    <p class="flex h-6 min-w-0 items-center gap-2 text-sm text-white/60" role="status">
      {#if !target && !loading}
        Pas encore d'épisode
      {:else if !found}
        <span class="loading loading-dots loading-sm"></span> Recherche de la source
      {:else if chosen}
        <SourceLine stream={chosen} />
        {#if found.streams.length > 1}<span class="shrink-0">+{found.streams.length - 1} autre{found.streams.length > 2 ? 's' : ''}</span>{/if}
      {:else}
        {found.skipped ? `Aucun lien direct (${found.skipped} source${found.skipped > 1 ? 's' : ''} ignorée${found.skipped > 1 ? 's' : ''})` : found.asked ? 'Aucune source trouvée' : 'Aucune extension de vidéo pour ce titre'}
      {/if}
    </p>
  </div>

  {#if isSeries && seasons.length}
    <section class="shrink-0" data-block-exit="left right">
      <Shelf class="gap-2">
        {#each seasons as s (s)}
          <button id="season-{meta.id}-{s}" class="btn btn-sm {s === season ? 'btn-primary' : ''}" aria-pressed={s === season} onclick={() => pickSeason(s)}>Saison {s}</button>
        {/each}
      </Shelf>
    </section>
    <section class="shrink-0" data-block-exit="left right">
      <Shelf bind:el={episodesEl}>
        {#each episodes.filter((v) => v.season === season) as v, i (v.id)}
          <div class="enter w-64 shrink-0" style="--i:{Math.min(i, 9)}">
            <button id="ep-{v.id}" class="tile relative block aspect-video w-full cursor-pointer overflow-hidden rounded-box bg-base-300" aria-label="Épisode {v.episode ?? v.number}, {v.name ?? v.title}" onclick={() => start(toVideo(v))}>
              {#if v.thumbnail}<img src={v.thumbnail} alt="" loading="lazy" decoding="async" class="size-full object-cover" onerror={(e) => e.currentTarget.remove()} />{/if}
            </button>
            <p class="mt-3 truncate text-sm font-semibold">{v.episode ?? v.number}. {v.name ?? v.title}</p>
            <p class="line-clamp-2 text-xs text-white/60">{v.overview ?? v.description ?? ''}</p>
          </div>
        {/each}
      </Shelf>
    </section>
  {/if}
</div>
