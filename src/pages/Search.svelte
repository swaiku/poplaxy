<script lang="ts">
  import { t } from '$lib/i18n'
  import type { Meta, PageProps } from '$lib/types'
  import { tick, untrack } from 'svelte'
  import { History } from '@lucide/svelte'
  import { app, toast } from '$lib/state/app.svelte'
  import { browse, genres, search, setRecent, sorts, type Sort } from '$lib/state/catalog'
  import { focus, isTyping } from '$lib/utils/remote'
  import Grid from '$lib/components/Grid.svelte'
  import FilterButton from '$lib/components/FilterButton.svelte'
  import StationFilters from '$lib/components/radio/StationFilters.svelte'
  import StationGrid from '$lib/components/radio/StationGrid.svelte'
  import StationPickers from '$lib/components/radio/StationPickers.svelte'
  import StationResults from '$lib/components/radio/StationResults.svelte'
  import { createStations } from '$lib/state/radio.svelte'
  import Endless from '$lib/components/Endless.svelte'
  import Picker from '$lib/components/Picker.svelte'
  import SearchField from '$lib/components/SearchField.svelte'

  const props: PageProps['search'] = $props() // query: search already made, from the name of an actor
  const TYPES = $derived([
    { label: t('All'), value: undefined },
    { label: t('Movies'), value: 'movie' },
    { label: t('Series'), value: 'series' },
    ...(app.prefs.hiddenTabs?.includes('anime') ? [] : [{ label: t('Anime'), value: 'anime' }]),
    ...(app.prefs.radio ? [{ label: t('Radio'), value: 'radio' }] : []),
  ])
  const SORTS: Record<Sort, string> = { popular: t('Popular'), rated: t('Top rated'), new: t('Newest') }
  let text = $state(untrack(() => props.query ?? ''))
  let type = $state<string>()
  let results = $state.raw<Meta[]>() // undefined: no search yet
  let shownFor = $state('')
  let input = $state<HTMLInputElement>()
  let found: HTMLElement

  const query = $derived(text.trim())
  const active = $derived(query.length > 1)
  const titles = $derived(active && type !== 'radio')
  const stations = createStations(
    () => text,
    () => type === 'radio',
  )
  // Among all the results, a few stations of any country.
  const FEW = 14
  const everywhere = createStations(
    () => text,
    () => !!app.prefs.radio && active && !type,
  )
  everywhere.widen()
  const radios = $derived(app.prefs.radio && !type ? everywhere.list.slice(0, FEW) : [])
  // The catalogs of anime are asked alone.
  const scope = $derived(type === 'anime' ? type : undefined)
  const asked = $derived(`${scope}|${query}`)
  const busy = $derived(titles && shownFor !== asked)
  const SHOWN = 70
  const TYPING = 250 // ms without a keystroke before searching
  const visible = $derived((results ?? []).filter((m) => !type || type === 'anime' || m.type === type).slice(0, SHOWN))

  // Without a search: the filters, which only offer what the catalogs can answer.
  let picked = $state<string[]>([])
  let sort = $state<Sort>('popular')
  const genreList = $derived([...new Set((type ? [type] : ['movie', 'series']).flatMap(genres))])
  const chosenGenres = $derived(genreList.filter((g) => picked.includes(g)))
  // A catalog only answers one genre: those of each are mixed, for titles of any of them.
  const browseAll = (sort: Sort) => (chosenGenres.length ? chosenGenres : [undefined]).flatMap((g) => browse(type, g, sort))
  const sortList = $derived(sorts.filter((s) => s === 'popular' || browseAll(s).length))
  const chosenSort = $derived(sortList.includes(sort) ? sort : 'popular')
  const shelf = $derived(app.ready && type !== 'radio' ? browseAll(chosenSort) : [])
  const genreLabel = $derived(t(chosenGenres[0] ?? 'All genres') + (chosenGenres.length > 1 ? ` +${chosenGenres.length - 1}` : ''))
  const toggleGenre = (g?: string) => (picked = !g ? [] : picked.includes(g) ? picked.filter((x) => x !== g) : [...picked, g])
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
    if (!titles) {
      results = undefined
      shownFor = ''
      return
    }
    const t = setTimeout(() => run(q, key, only), TYPING)
    return () => clearTimeout(t)
  })

  // Enter after typing goes to the first result; after that, OK on the field stays there.
  let submitted = ''
  async function submit() {
    if (!active || submitted === query) return
    submitted = query
    if (busy) await run(query, asked, scope)
    await tick()
    focus(found.querySelector('button'))
  }

  const remember = () => active && setRecent(query)

  function fill(value: string) {
    text = value
    focus(input)
  }

  // Physical keyboard: typing from the results goes back to the field.
  function typeAhead(e: KeyboardEvent) {
    if (isTyping(e) && document.activeElement !== input && !picking && !stations.picking && !input?.closest('main')?.inert) input?.focus()
  }
</script>

<svelte:window onkeydown={typeAhead} />

{#snippet filter(id: 'genre' | 'sort', label: string, on: boolean)}
  <FilterButton
    id="filter-{id}"
    name={id === 'genre' ? t('Genre') : t('Sort by')}
    {label}
    {on}
    open={picking === id}
    onclick={() => (picking = id)}
  />
{/snippet}

<div class="vt-content below-menu scroller flex flex-col gap-6 pt-6 pb-8 side:pt-10">
  <SearchField id="search" bind:text bind:input busy={busy || stations.busy} placeholder={t('A movie, a series…')} onsubmit={submit} />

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
        class="btn {type === value ? 'btn-primary' : ''}"
        aria-pressed={type === value}
        onclick={() => (type = value)}>{label}</button
      >
    {/each}
    {#if type === 'radio'}
      <span class="mx-2 h-6 w-px bg-white/20 narrow:hidden"></span>
      <StationFilters {stations} />
    {:else if !active}
      <!-- The search of the addons cannot be combined with these. -->
      <span class="mx-2 h-6 w-px bg-white/20 narrow:hidden"></span>
      {#if genreList.length}{@render filter('genre', genreLabel, !!chosenGenres.length)}{/if}
      {#if sortList.length > 1}{@render filter('sort', SORTS[chosenSort], chosenSort !== 'popular')}{/if}
    {/if}
  </section>

  <div bind:this={found} class="contents">
    {#if type === 'radio'}
      <StationResults {stations} {query} onopen={remember} />
    {:else if active}
      {#if visible.length}
        <Grid metas={visible} onopen={remember} class="px-20 narrow:px-(--gutter) transition-opacity {busy ? 'opacity-50' : ''}" />
      {/if}
      {#if radios.length}
        <h2 class="-mb-3 shrink-0 px-(--gutter) text-lg font-bold">{t('Radio stations')}</h2>
        <StationGrid id="radio" list={radios} onopen={remember} />
      {:else if !visible.length && !busy && !everywhere.busy}
        <p class="enter text-center text-lg text-faint" role="status">{t('No result for “{query}”.', { query })}</p>
      {/if}
    {:else if app.ready}
      {#key shelf.map((c) => c.url).join()}<Endless catalogs={shelf} />{/key}
    {/if}
  </div>
</div>

{#if picking === 'genre'}
  <Picker
    label={t('Genre')}
    options={[[undefined, t('All genres')], ...genreList.map((g) => [g, t(g)] as const)]}
    values={chosenGenres.length ? chosenGenres : [undefined]}
    onpick={toggleGenre}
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
<StationPickers {stations} />
