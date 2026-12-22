<script>
  import { catalogs } from '../lib/store.svelte.js'
  import Row from '../Row.svelte'
  let { type, genre } = $props()
  const rows = $derived(catalogs(type, { genre }))
</script>

<div class="vt-content scroller flex h-full flex-col gap-4 py-12">
  <h1 class="px-(--gutter) font-display text-6xl uppercase">{genre}</h1>
  {#each rows as catalog (catalog.key)}<Row {catalog} hideEmpty />{/each}
</div>
