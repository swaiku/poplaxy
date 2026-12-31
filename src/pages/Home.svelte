<script lang="ts">
  import { platform } from '$lib/platform'
  import { t } from '$lib/i18n'
  import type { Catalog, Meta, PageProps, ProgressEntry, Screen } from '$lib/types'
  import { tick, untrack } from 'svelte'
  import { prefersReducedMotion } from 'svelte/motion'
  import { innerWidth } from 'svelte/reactivity/window'
  import { app } from '$lib/state/app.svelte'
  import { fetchCatalog, fetchCredits, isOwn, rowsOf } from '$lib/state/catalog'
  import { episodeTag } from '$lib/i18n/format'
  import { checkWaiting } from '$lib/state/playback'
  import { update } from '$lib/state/update.svelte'
  import { mergeResults } from '$lib/utils/search'
  import { instead } from '$lib/utils/picture'
  import { wideOf } from '$lib/utils/protocol'
  import { focusFirst, inUse, leaving } from '$lib/utils/remote'
  import ResumeMenu from '$lib/components/home/ResumeMenu.svelte'
  import GenreShelf from '$lib/components/home/GenreShelf.svelte'
  import Shelf from '$lib/components/Shelf.svelte'
  import Backdrop from '$lib/components/Backdrop.svelte'
  import Spotlight from '$lib/components/home/Spotlight.svelte'
  import Row from '$lib/components/Row.svelte'
  import UpdateDialog from '$lib/components/home/UpdateDialog.svelte'
  let { type }: PageProps['home'] = $props()

  const keyOf = (c: Catalog) => (isOwn(c) ? c.url : c.key) // a row only loads once
  const screen = $derived((type ?? 'home') as Screen)
  const rows = $derived(app.ready ? rowsOf(screen).filter((c) => !isOwn(c) || !c.url.endsWith('|')) : []) // an empty list has no row
  const resume = $derived(type ? [] : app.progress.filter((e) => !e.waiting))
  const chosen = $derived(rows.filter((c) => app.prefs.screens?.[screen]?.spotlight?.includes(c.key)))
  // Featured movies: those of the first row, right below. Otherwise the top of the catalogs chosen for this screen,
  // or of the first two when "Continue watching" took the place of the first row.
  const linked = $derived(!resume.length && !chosen.length && rows.length > 0)
  let spots = $state.raw<Meta[]>([])
  let at = $state(0)
  const next = $derived<Meta | undefined>(spots[(at + 1) % spots.length])
  let held = $state(false) // on the buttons of the title
  let browsing = $state(false) // the row is being browsed: it stops moving by itself
  let menu = $state.raw<{ entry: ProgressEntry; from: HTMLElement }>() // card to resume whose options are open
  let below = $state(false) // scrolled below the first screen
  const still = $derived(prefersReducedMotion.current)
  const running = $derived(!still && !browsing && !held && !below && !menu && app.stack.length === 1)
  const advance = () => (at = (at + 1) % spots.length)
  // The next title is ready before its turn.
  $effect(() => {
    for (const src of [next?.background, next?.logo]) if (src) new Image().src = src
    if (next) fetchCredits(next)
  })
  const FEATURED = 8
  let mixed = false
  function feature(metas: Meta[], mix: boolean) {
    mixed = mix
    at = 0
    spots = metas
  }
  $effect(() => {
    const sources = chosen.length ? chosen : rows.filter((c) => !isOwn(c)).slice(0, 2)
    if (linked || !sources.length || mixed) return
    Promise.all(sources.map((c) => fetchCatalog(c.url).catch(() => []))).then((lists) => {
      if (!linked && !mixed)
        feature(
          mergeResults(lists, '')
            .filter((m) => m.background)
            .slice(0, FEATURED),
          true,
        )
      begin()
    })
  })
  if (untrack(() => resume.length)) app.started = true // the first card to resume (data-first) takes the focus without waiting for the catalogs
  // Without the addons there is nobody to ask.
  const check = () => app.ready && !document.hidden && checkWaiting()
  $effect(() => {
    if (app.ready) untrack(check)
  })
  let root: HTMLElement
  let height = $state(0)
  const ROW = 17.5 // rem
  // Number of whole rows that fit on screen; the size of a rem follows the window.
  const fit = $derived.by(() => {
    void innerWidth.current
    return Math.max(1, Math.floor(height / parseFloat(getComputedStyle(document.documentElement).fontSize) / ROW))
  })

  function firstLoad(metas: Meta[]) {
    feature(metas, false)
    if (metas[0]) begin()
  }
  // Only at startup does the focus go to "Play"; after that it stays on the chosen tab.
  async function begin() {
    if (app.started) return
    app.started = true
    await tick()
    if (app.stack.length === 1 && !update.offered) focusFirst(root) // otherwise the dialog has it
  }
</script>

<!-- A TV may keep the app open for days. -->
<svelte:document onvisibilitychange={check} />

<!-- The gauge is also the timer: the end of its animation brings the next title. -->
{#snippet gauge()}<i
    class="gauge block h-full bg-white"
    style:animation-play-state={running ? 'running' : 'paused'}
    onanimationend={advance}
  ></i>{/snippet}

<div bind:this={root} class="h-full">
  <Backdrop src={spots[at]?.background} hidden={below} />

  <!-- First screen: the featured titles and a single row. Further down, only whole rows; they only snap on a TV, a wheel scrolls freely. -->
  <div
    bind:clientHeight={height}
    class="vt-rows scroller @container-size absolute inset-x-0 top-20 side:top-4 bottom-0 short:top-18 {platform.couch
      ? 'snap-y snap-mandatory'
      : ''}"
    style="--row:calc(100cqh / {fit})"
  >
    <div {@attach leaving((v) => (below = v))} class="flex min-h-full snap-start flex-col pb-4 {type ? 'gap-2' : 'gap-4'}">
      <div class="flex-1"></div>
      {#if spots.length}<Spotlight
          meta={spots[at]}
          next={!linked && spots.length > 1 ? next : undefined}
          {gauge}
          onnext={advance}
          onhold={(v) => (held = v)}
        />{/if}
      {#if resume.length}
        <section class="shrink-0" data-snap="end" data-block-exit="left right">
          <h2 class="px-(--gutter) text-lg font-bold">{t('Continue watching')}</h2>
          <Shelf>
            {#each resume as e, i (e.meta.id)}
              <button
                id="resume-{e.meta.id}"
                data-first={i === 0 || undefined}
                style:--i={Math.min(i, 9)}
                class="tile enter relative aspect-video w-64 shrink-0 cursor-pointer overflow-hidden rounded-box bg-base-300"
                aria-label={t('{name}, resume options', { name: e.meta.name })}
                aria-haspopup="menu"
                onclick={(ev) => (menu = { entry: $state.snapshot(e), from: ev.currentTarget })}
                oncontextmenu={(ev) => {
                  ev.preventDefault()
                  menu = { entry: $state.snapshot(e), from: ev.currentTarget }
                }}
              >
                <img
                  src={wideOf(e.meta) ?? e.meta.poster}
                  onerror={instead(e.meta.poster)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  class="size-full object-cover"
                />
                <span class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black to-transparent p-3 pt-8 text-left text-sm font-semibold">
                  {e.meta.name}{e.video.episode ? ` · ${episodeTag(e.video)}` : ''}
                  <progress class="progress progress-accent block h-1" value={e.pos} max={e.dur || 1}></progress>
                </span>
              </button>
            {/each}
          </Shelf>
        </section>
      {:else if rows.length}
        <div class="shrink-0" {@attach inUse((used) => (browsing = used))}>
          {#key keyOf(rows[0])}
            {#if linked}<Row catalog={rows[0]} snap="end" onload={firstLoad} bind:spot={at} {gauge} />
            {:else}<Row catalog={rows[0]} snap="end" />{/if}{/key}
        </div>
      {:else if app.ready}
        <p class="px-(--gutter) text-faint">{t('No catalog here. Choose some in the settings.')}</p>
      {:else}
        <span class="loading loading-spinner loading-xl mx-(--gutter)"></span>
      {/if}
      {#if type && rows.length}
        <section class="shrink-0" data-snap="end" data-block-exit="left right">
          <GenreShelf {type} />
        </section>
      {/if}
    </div>

    {#each resume.length ? rows : rows.slice(1) as catalog (keyOf(catalog))}
      <Row {catalog} class={platform.couch ? 'h-(--row) snap-start' : 'h-74'} snap="start" />
    {/each}
  </div>
</div>

{#if menu}<ResumeMenu {...menu} onclose={() => (menu = undefined)} />
{:else if update.offered && app.stack.at(-1)?.page === 'home'}<UpdateDialog />{/if}
