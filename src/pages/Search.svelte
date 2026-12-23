<script lang="ts">
  import { t } from '$lib/i18n'
  import type { Meta, PageProps } from '$lib/types'
  import { tick, untrack } from 'svelte'
  import { Search, X, History, ChevronDown } from '@lucide/svelte'
  import { app, toast } from '$lib/state/app.svelte'
  import { browse, genres, search, setRecent, sorts, type Sort } from '$lib/state/catalog'
  import { focus, keyboardOnDemand } from '$lib/utils/remote'
  import Grid from '$lib/components/Grid.svelte'
  import Endless from '$lib/components/Endless.svelte'
  import Picker from '$lib/components/Picker.svelte'

  const props: PageProps['search'] = $props() // query: search already made, from the name of an actor
  const TYPES = $derived([
    { label: t('All'), value: undefined },
    { label: t('Movies'), value: 'movie' },
    { label: t('Series'), value: 'series' },
    ...(app.prefs.hiddenTabs?.includes('anime') ? [] : [{ label: t('Anime'), value: 'anime' }]),
  ])
  const SORTS: Record<Sort, string> = { popular: t('Popular'), rated: t('Top rated'), new: t('Newest') }
  let text = $state(untrack(() => props.query ?? ''))
  let type = $state<string>()
  let results = $state.raw<Meta[]>() // undefined: no search yet
  let shownFor = $state('')
  let input: HTMLInputElement
  let grid = $state<HTMLElement>()

  const query = $derived(text.trim())
  const active = $derived(query.length > 1)
  // The catalogs of anime are asked alone.
  const scope = $derived(type === 'anime' ? type : undefined)
  const asked = $derived(`${scope}|${query}`)
  const busy = $derived(active && shownFor !== asked)
  const SHOWN = 70
  const TYPING = 250 // ms without a keystroke before searching
  const visible = $derived((results ?? []).filter((m) => !type || type === 'anime' || m.type === type).slice(0, SHOWN))

  // Without a search: the filters, which only offer what the catalogs can answer.
  let genre = $state<string>()
  let sort = $state<Sort>('popular')
  const genreList = $derived([...new Set((type ? [type] : ['movie', 'series']).flatMap(genres))])
  const chosenGenre = $derived(genre && genreList.includes(genre) ? genre : undefined)
  const sortList = $derived(sorts.filter((s) => s === 'popular' || browse(type, chosenGenre, s).length))
  const chosenSort = $derived(sortList.includes(sort) ? sort : 'popular')
  const shelf = $derived(app.ready ? browse(type, chosenGenre, chosenSort) : [])
  let picking = $state<'genre' | 'sort'>()
  function stopPicking() {
    const id = `filter-${picking}`
    picking = undefined
    tick().then(() => focus(document.getElementById(id)))
  }

  async function run(q: string, key: string, only?: string) {
    const found = await search(q, only).catch((e: Error) => (toast(t(e.message)), []))
    if (key !== asked) return // a more recent keystroke took over
    results = found
    shownFor = key
  }
  // The previous results stay on screen while typing, without flickering.
  $effect(() => {
    const [q, key, only] = [query, asked, scope]
    if (!active) {
      results = undefined
      shownFor = ''
      return
    }
    const t = setTimeout(() => run(q, key, only), TYPING)
    return () => clearTimeout(t)
  })

  // Enter after typing goes to the first result; after that, OK on the field stays there.
  let submitted = ''
  async function submit(e: SubmitEvent) {
    e.preventDefault()
    if (!active || submitted === query) return
    submitted = query
    if (busy) await run(query, asked, scope)
    await tick()
    focus(grid?.querySelector('button'))
  }

  function fill(value: string) {
    text = value
    focus(input)
  }

  // Physical keyboard: typing from the results goes back to the field.
  function typeAhead(e: KeyboardEvent) {
    if (
      e.key.length === 1 &&
      e.key !== ' ' &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      document.activeElement !== input &&
      !picking &&
      !input.closest('main')?.inert
    )
      input.focus()
  }
</script>

<svelte:window onkeydown={typeAhead} />

{#snippet filter(id: 'genre' | 'sort', label: string, on: boolean)}
  <button
    id="filter-{id}"
    class="btn btn-sm {on ? 'btn-primary' : ''}"
    aria-haspopup="listbox"
    aria-expanded={picking === id}
    aria-label="{id === 'genre' ? t('Genre') : t('Sort by')}, {label}"
    onclick={() => (picking = id)}>{label}<ChevronDown class="size-4 opacity-60" /></button
  >
{/snippet}

<div class="vt-content scroller flex h-full flex-col gap-6 pt-26 side:pt-10 pb-8">
  <form class="mx-auto flex w-full max-w-3xl shrink-0 narrow:px-(--gutter) items-center gap-3 p-1" role="search" onsubmit={submit}>
    <label class="input input-xl flex-1 gap-3 bg-base-200">
      {#if busy}<span class="loading loading-spinner size-6"></span>{:else}<Search class="size-6 opacity-60" />{/if}
      <input
        id="search"
        data-first
        bind:this={input}
        {@attach keyboardOnDemand}
        bind:value={text}
        type="text"
        enterkeyhint="search"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        placeholder={t('A movie, a series…')}
        aria-label={t('Search')}
      />
    </label>
    {#if text}<button id="search-clear" type="button" class="btn btn-xl btn-circle" aria-label={t('Clear')} onclick={() => fill('')}
        ><X class="size-6" /></button
      >{/if}
  </form>

  {#if !active && app.searches.length}
    <section class="shrink-0 px-(--gutter)" data-block-exit="left right">
      <h2 class="mb-3 text-lg font-bold">{t('Recent searches')}</h2>
      <div class="flex flex-wrap gap-2">
        {#each app.searches as s, i (s)}<button id="recent-{i}" class="btn enter" style="--i:{i}" onclick={() => fill(s)}
            ><History class="size-4 opacity-60" />{s}</button
          >{/each}
        <button
          id="recent-clear"
          class="btn btn-ghost"
          onclick={() => {
            setRecent()
            focus(input)
          }}>{t('Clear all')}</button
        >
      </div>
    </section>
  {/if}

  <section class="flex shrink-0 flex-wrap items-center justify-center gap-2 px-(--gutter)" data-block-exit="left right">
    {#each TYPES as { label, value } (label)}
      <button
        id="filter-{value ?? 'all'}"
        class="btn btn-sm {type === value ? 'btn-primary' : ''}"
        aria-pressed={type === value}
        onclick={() => (type = value)}>{label}</button
      >
    {/each}
    {#if !active}
      <!-- The search of the addons cannot be combined with these. -->
      <span class="mx-2 h-6 w-px bg-white/20 narrow:hidden"></span>
      {#if genreList.length}{@render filter('genre', chosenGenre ?? t('All genres'), !!chosenGenre)}{/if}
      {#if sortList.length > 1}{@render filter('sort', SORTS[chosenSort], chosenSort !== 'popular')}{/if}
    {/if}
  </section>

  {#if active}
    {#if visible.length}
      <Grid
        bind:el={grid}
        metas={visible}
        onopen={() => setRecent(query)}
        class="px-20 narrow:px-(--gutter) transition-opacity {busy ? 'opacity-50' : ''}"
      />
    {:else if !busy}
      <p class="enter text-center text-lg text-white/60" role="status">{t('No result for “{query}”.', { query })}</p>
    {/if}
  {:else if app.ready}
    {#key shelf.map((c) => c.url).join()}<Endless catalogs={shelf} />{/key}
  {/if}
</div>

{#if picking === 'genre'}
  <Picker
    label={t('Genre')}
    options={[[undefined, t('All genres')], ...genreList.map((g) => [g, g] as const)]}
    value={chosenGenre}
    onpick={(g) => (genre = g)}
    onclose={stopPicking}
  />
{:else if picking === 'sort'}
  <Picker
    label={t('Sort by')}
    options={sortList.map((s) => [s, SORTS[s]] as const)}
    value={chosenSort}
    onpick={(s) => (sort = s)}
    onclose={stopPicking}
  />
{/if}
