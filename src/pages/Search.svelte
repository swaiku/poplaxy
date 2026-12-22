<script>
  import { tick } from 'svelte'
  import { Search, X, History } from '@lucide/svelte'
  import { app, catalogs, genres, push, search, setRecent, toast } from '../lib/store.svelte.js'
  import { focus } from '../lib/remote.js'
  import Shelf from '../Shelf.svelte'
  import Poster from '../Poster.svelte'
  import Row from '../Row.svelte'

  const uid = $props.id()
  const TYPES = { Tout: undefined, Films: 'movie', Séries: 'series' }
  let text = $state('')
  let type = $state()
  let results = $state.raw() // undefined : pas encore de recherche
  let shownFor = $state('')
  let input, grid

  const query = $derived(text.trim())
  const active = $derived(query.length > 1)
  const busy = $derived(active && shownFor !== query)
  const visible = $derived((results ?? []).filter((m) => !type || m.type === type).slice(0, 70))

  async function run(q) {
    const found = await search(q).catch((e) => (toast(e.message), []))
    if (q !== query) return // une frappe plus récente a pris le relais
    results = found
    shownFor = q
  }
  // Les anciens résultats restent affichés pendant la frappe, sans clignotement.
  $effect(() => {
    const q = query
    if (!active) {
      results = undefined
      shownFor = ''
      return
    }
    const t = setTimeout(() => run(q), 250)
    return () => clearTimeout(t)
  })

  // Entrée après une saisie mène au premier résultat ; ensuite, OK sur le champ rouvre le clavier de la TV.
  let submitted = ''
  async function submit(e) {
    e.preventDefault()
    if (!active || submitted === query) return
    submitted = query
    if (busy) await run(query)
    await tick()
    focus(grid?.querySelector('button'))
  }

  function fill(value) {
    text = value
    focus(input)
  }

  // Clavier physique : taper depuis les résultats reprend la saisie.
  function typeAhead(e) {
    if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey && document.activeElement !== input && !input.closest('main').inert) input.focus()
  }
</script>

<svelte:window onkeydown={typeAhead} />

<div class="vt-content scroller flex h-full flex-col gap-6 pt-26 pb-8">
  <form class="mx-auto flex w-full max-w-3xl shrink-0 narrow:px-(--gutter) items-center gap-3 p-1" role="search" onsubmit={submit}>
    <label class="input input-xl flex-1 gap-3 bg-base-200">
      {#if busy}<span class="loading loading-spinner size-6"></span>{:else}<Search class="size-6 opacity-60" />{/if}
      <input id="search" data-first bind:this={input} bind:value={text} type="text" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Un film, une série…" aria-label="Rechercher" />
    </label>
    {#if text}<button id="search-clear" type="button" class="btn btn-xl btn-circle" aria-label="Effacer" onclick={() => fill('')}><X class="size-6" /></button>{/if}
  </form>

  {#if active}
    <section class="flex shrink-0 items-center justify-center gap-2" data-block-exit="left right">
      {#each Object.entries(TYPES) as [label, value] (label)}
        <button id="filter-{label}" class="btn btn-sm {type === value ? 'btn-primary' : ''}" aria-pressed={type === value} onclick={() => (type = value)}>{label}</button>
      {/each}
    </section>
    {#if visible.length}
      <section bind:this={grid} class="flex shrink-0 flex-wrap gap-x-4 gap-y-6 px-20 narrow:justify-center narrow:px-(--gutter) transition-opacity {busy ? 'opacity-50' : ''}" data-block-exit="left right">
        {#each visible as meta, i (meta.id)}
          <div class="w-36">
            <Poster {meta} {i} uid="{uid}-{meta.id}" onopen={() => setRecent(query)} />
            <p class="mt-3 truncate text-sm font-semibold">{meta.name}</p>
            <p class="text-xs text-white/60">{meta.type === 'series' ? 'Série' : 'Film'}{meta.releaseInfo ? ` · ${meta.releaseInfo}` : ''}</p>
          </div>
        {/each}
      </section>
    {:else if !busy}
      <p class="enter text-center text-lg text-white/60" role="status">Aucun résultat pour « {query} ».</p>
    {/if}
  {:else}
    {#if app.searches.length}
      <section class="shrink-0 px-(--gutter)" data-block-exit="left right">
        <h2 class="mb-3 text-lg font-bold">Recherches récentes</h2>
        <div class="flex flex-wrap gap-2">
          {#each app.searches as s, i (s)}<button id="recent-{i}" class="btn enter" style="--i:{i}" onclick={() => fill(s)}><History class="size-4 opacity-60" />{s}</button>{/each}
          <button id="recent-clear" class="btn btn-ghost" onclick={() => { setRecent(); focus(input) }}>Tout effacer</button>
        </div>
      </section>
    {/if}
    <section class="shrink-0" data-block-exit="left right">
      <h2 class="px-(--gutter) text-lg font-bold">Parcourir par genre</h2>
      <Shelf>
        {#each genres('movie') as g, i (g)}
          <button id="sgenre-{g}" style="--i:{Math.min(i, 9)}" class="tile enter relative shrink-0 cursor-pointer overflow-hidden rounded-box border border-white/10 bg-base-200 px-6 py-4 font-display text-2xl uppercase" onclick={() => push('genre', { type: 'movie', genre: g })}>{g}</button>
        {/each}
      </Shelf>
    </section>
    {#each catalogs().slice(0, 2) as catalog (catalog.key)}<Row {catalog} />{/each}
  {/if}
</div>
