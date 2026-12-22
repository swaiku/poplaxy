<script>
  import { tick } from 'svelte'
  import { fetchCatalog } from './lib/store.svelte.js'
  import { focusIfLost } from './lib/remote.js'
  import Shelf from './Shelf.svelte'
  import Poster from './Poster.svelte'
  let { catalog, onselect, onload, hideEmpty = false } = $props()
  const uid = $props.id()
  let metas = $state.raw()
  let failed = $state(false)

  async function load() {
    failed = false
    try {
      metas = await fetchCatalog(catalog.url)
      await tick()
      focusIfLost()
      onload?.(metas)
    } catch {
      failed = true
    }
  }

  // La rangée ne charge et ne crée ses affiches qu'à l'approche de l'écran.
  function near(node) {
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      load()
    }, { rootMargin: '100%' })
    io.observe(node)
    return () => io.disconnect()
  }
</script>

{#if !(hideEmpty && metas?.length === 0)}
  <section {@attach near} class="h-68" data-block-exit="left right">
    <h2 class="px-(--gutter) text-lg font-bold">{catalog.title}</h2>
    <Shelf>
      {#if failed}
        <button id="{uid}-retry" class="btn mt-20" onclick={load}>Chargement impossible, réessayer</button>
      {:else if metas}
        {#each metas as meta, i (i)}<Poster {meta} {i} uid="{uid}-{i}" {onselect} />{:else}<p class="text-white/60">Rien ici.</p>{/each}
      {:else}
        {#each { length: 9 }}<div class="skeleton aspect-2/3 w-36 shrink-0"></div>{/each}
      {/if}
    </Shelf>
  </section>
{/if}
