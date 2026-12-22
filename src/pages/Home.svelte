<script>
  import { app, catalogs, genres, push } from '../lib/store.svelte.js'
  import { focusFirst } from '../lib/remote.js'
  import ResumeMenu from '../ResumeMenu.svelte'
  import Shelf from '../Shelf.svelte'
  import Backdrop from '../Backdrop.svelte'
  import Title from '../Title.svelte'
  import Row from '../Row.svelte'
  let { type } = $props()

  const rows = $derived(app.ready ? catalogs(type) : [])
  const resume = $derived(app.progress.filter((e) => !type || e.meta.type === type))
  let selected = $state.raw()
  let menu = $state.raw() // { entry, from } : carte de « Reprendre » dont les options sont ouvertes
  let root

  function firstLoad(metas) {
    selected ??= metas[0]
    // Au lancement seulement, le focus va sur la première affiche ; ensuite il reste sur l'onglet choisi.
    if (app.started || !metas[0]) return
    app.started = true
    if (app.stack.length === 1) focusFirst(root)
  }
</script>

<div bind:this={root} class="h-full">
  <Backdrop src={selected?.background ?? selected?.poster} />
  <div class="absolute top-24 left-(--gutter) flex h-60 short:top-18 short:h-28 flex-col justify-end gap-3">
    {#if selected}<Title meta={selected} />{/if}
  </div>

  <div class="vt-rows scroller absolute inset-x-0 top-88 bottom-0 short:top-50 flex flex-col gap-4 pb-8">
    {#if resume.length}
      <section class="shrink-0" data-block-exit="left right">
        <h2 class="px-(--gutter) text-lg font-bold">Reprendre</h2>
        <Shelf>
          {#each resume as e, i (e.meta.id)}
            <button id="resume-{e.meta.id}" style="--i:{Math.min(i, 9)}" class="tile enter relative aspect-video w-64 shrink-0 cursor-pointer overflow-hidden rounded-box bg-base-300" aria-label="{e.meta.name}, options de reprise" onfocus={() => (selected = e.meta)} aria-haspopup="menu" onclick={(ev) => (menu = { entry: $state.snapshot(e), from: ev.currentTarget })} oncontextmenu={(ev) => { ev.preventDefault(); menu = { entry: $state.snapshot(e), from: ev.currentTarget } }}>
              <img src={e.meta.background ?? e.meta.poster} alt="" loading="lazy" decoding="async" class="size-full object-cover" />
              <span class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black to-transparent p-3 pt-8 text-left text-sm font-semibold">
                {e.meta.name}{e.video.episode ? ` · S${e.video.season} É${e.video.episode}` : ''}
                <progress class="progress progress-accent block h-1" value={e.pos} max={e.dur || 1}></progress>
              </span>
            </button>
          {/each}
        </Shelf>
      </section>
    {/if}

    {#each rows as catalog, i (catalog.key)}
      <Row {catalog} onselect={(m) => (selected = m)} onload={i === 0 ? firstLoad : undefined} />
      {#if i === 0 && type}
        <section class="shrink-0" data-block-exit="left right">
          <Shelf>
            {#each genres(type) as g, i (g)}
              <button id="genre-{g}" style="--i:{Math.min(i, 9)}" class="tile enter relative shrink-0 overflow-hidden cursor-pointer rounded-box border border-white/10 bg-base-200 px-6 py-4 font-display text-2xl uppercase" onclick={() => push('genre', { type, genre: g })}>{g}</button>
            {/each}
          </Shelf>
        </section>
      {/if}
    {:else}
      {#if app.ready}
        <p class="px-(--gutter) text-white/60">Aucun catalogue. Ajoute une extension depuis l'onglet Extensions.</p>
      {:else}
        <span class="loading loading-spinner loading-xl mx-(--gutter)"></span>
      {/if}
    {/each}
  </div>
</div>

{#if menu}<ResumeMenu {...menu} onclose={() => (menu = undefined)} />{/if}
