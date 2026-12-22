<script lang="ts">
  import { t } from '$lib/i18n'
  import type { Meta, PageProps, ProgressEntry } from '$lib/types'
  import { tick, untrack } from 'svelte'
  import { app } from '$lib/state/app.svelte'
  import { catalogs, fetchCatalog, genres } from '$lib/state/catalog'
  import { push } from '$lib/state/navigation'
  import { episodeTag } from '$lib/i18n/format'
  import { mergeResults } from '$lib/utils/search'
  import { focusFirst, leaving, usingMouse } from '$lib/utils/remote'
  import ResumeMenu from '$lib/components/ResumeMenu.svelte'
  import Shelf from '$lib/components/Shelf.svelte'
  import Backdrop from '$lib/components/Backdrop.svelte'
  import Spotlight from '$lib/components/Spotlight.svelte'
  import Row from '$lib/components/Row.svelte'
  let { type }: PageProps['home'] = $props()

  const rows = $derived(app.ready ? catalogs(type) : [])
  const resume = $derived(type ? [] : app.progress)
  // Featured movies: those of the first row, right below. On the home page, when "Continue watching" took its place, the top of the first two catalogs.
  const linked = $derived(!resume.length && rows.length > 0)
  let spots = $state.raw<Meta[]>([])
  let at = $state(0)
  const next = $derived<Meta | undefined>(spots[(at + 1) % spots.length])
  let held = $state(false) // on the buttons of the title
  let browsing = $state(false) // the row is being browsed: it stops moving by itself
  let menu = $state.raw<{ entry: ProgressEntry; from: HTMLElement }>() // card to resume whose options are open
  let below = $state(false) // scrolled below the first screen
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const running = $derived(!still && !browsing && !held && !below && !menu && app.stack.length === 1)
  const advance = () => (at = (at + 1) % spots.length)
  // The next title is ready before its turn.
  $effect(() => {
    for (const src of [next?.background, next?.logo]) if (src) new Image().src = src
  })
  let mixed = false
  function feature(metas: Meta[], mix: boolean) {
    mixed = mix
    at = 0
    spots = metas
  }
  $effect(() => {
    if (linked || !rows.length || mixed) return
    Promise.all(rows.slice(0, 2).map((c) => fetchCatalog(c.url).catch(() => []))).then((lists) => {
      if (!linked && !mixed)
        feature(
          mergeResults(lists, '')
            .filter((m) => m.background)
            .slice(0, 8),
          true,
        )
    })
  })
  if (untrack(() => resume.length)) app.started = true // the first card to resume (data-first) takes the focus without waiting for the catalogs
  let root: HTMLElement
  let width = $state(0)
  let height = $state(0)
  // Number of whole rows (17.5 rem at least) that fit on screen; the size of a rem follows the window.
  const fit = $derived.by(() => {
    void width
    return Math.max(1, Math.floor(height / parseFloat(getComputedStyle(document.documentElement).fontSize) / 17.5))
  })

  async function firstLoad(metas: Meta[]) {
    feature(metas, false)
    // Only at startup does the focus go to "Play"; after that it stays on the chosen tab.
    if (app.started || !metas[0]) return
    app.started = true
    await tick()
    if (app.stack.length === 1) focusFirst(root)
  }
</script>

<svelte:window bind:innerWidth={width} />

<!-- The gauge is also the timer: the end of its animation brings the next title. -->
{#snippet gauge()}<i
    class="gauge block h-full bg-white"
    style:animation-play-state={running ? 'running' : 'paused'}
    onanimationend={advance}
  ></i>{/snippet}

<div bind:this={root} class="h-full">
  <Backdrop src={spots[at]?.background} hidden={below} />

  <!-- First screen: the featured titles and a single row. Further down, only whole rows. -->
  <div
    bind:clientHeight={height}
    class="vt-rows scroller @container-size absolute inset-x-0 top-20 side:top-4 bottom-0 snap-y snap-mandatory short:top-18"
    style="--row:calc(100cqh / {fit})"
  >
    <div {@attach leaving((v) => (below = v))} class="flex min-h-full snap-start flex-col pb-4 {type ? 'gap-2' : 'gap-4'}">
      <div class="flex-1"></div>
      {#if spots.length}<Spotlight
          meta={spots[at]}
          next={!linked && spots.length > 1 ? next : undefined}
          {gauge}
          onnext={advance}
          bind:held
        />{/if}
      {#if resume.length}
        <section class="shrink-0" data-snap="end" data-block-exit="left right">
          <h2 class="px-(--gutter) text-lg font-bold">{t('Continue watching')}</h2>
          <Shelf>
            {#each resume as e, i (e.meta.id)}
              <button
                id="resume-{e.meta.id}"
                data-first={i === 0 || undefined}
                style="--i:{Math.min(i, 9)}"
                class="tile enter relative aspect-video w-64 shrink-0 cursor-pointer overflow-hidden rounded-box bg-base-300"
                aria-label={t('{name}, resume options', { name: e.meta.name })}
                aria-haspopup="menu"
                onclick={(ev) => (menu = { entry: $state.snapshot(e), from: ev.currentTarget })}
                oncontextmenu={(ev) => {
                  ev.preventDefault()
                  menu = { entry: $state.snapshot(e), from: ev.currentTarget }
                }}
              >
                <img src={e.meta.background ?? e.meta.poster} alt="" loading="lazy" decoding="async" class="size-full object-cover" />
                <span class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black to-transparent p-3 pt-8 text-left text-sm font-semibold">
                  {e.meta.name}{e.video.episode ? ` · ${episodeTag(e.video)}` : ''}
                  <progress class="progress progress-accent block h-1" value={e.pos} max={e.dur || 1}></progress>
                </span>
              </button>
            {/each}
          </Shelf>
        </section>
      {:else if rows.length}
        <!-- With a mouse, the focus stays on the last hovered card: the pointer is what counts. -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="shrink-0"
          onfocusin={() => (browsing ||= !usingMouse())}
          onfocusout={() => (browsing = false)}
          onpointerenter={(e) => (browsing = e.pointerType === 'mouse')}
          onpointerleave={() => (browsing = false)}
        >
          <Row catalog={rows[0]} snap="end" onload={firstLoad} bind:spot={at} {gauge} />
        </div>
      {:else if app.ready}
        <p class="px-(--gutter) text-white/60">{t('No catalog. Add an addon in the settings.')}</p>
      {:else}
        <span class="loading loading-spinner loading-xl mx-(--gutter)"></span>
      {/if}
      {#if type && rows.length}
        <section class="shrink-0" data-snap="end" data-block-exit="left right">
          <Shelf>
            {#each genres(type) as g, i (g)}
              <button
                id="genre-{g}"
                style="--i:{Math.min(i, 9)}"
                class="tile enter relative shrink-0 cursor-pointer rounded-box border border-white/10 bg-base-200 px-5 py-2.5 font-display text-xl uppercase"
                onclick={() => push('genre', { type, genre: g })}>{g}</button
              >
            {/each}
          </Shelf>
        </section>
      {/if}
    </div>

    {#each resume.length ? rows : rows.slice(1) as catalog (catalog.key)}
      <Row {catalog} class="h-(--row) snap-start" snap="start" />
    {/each}
  </div>
</div>

{#if menu}<ResumeMenu {...menu} onclose={() => (menu = undefined)} />{/if}
