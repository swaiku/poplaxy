<script lang="ts">
  import { t } from '$lib/i18n'
  import type { PageProps } from '$lib/types'
  import { catalogs } from '$lib/state/catalog'
  import Row from '$lib/components/Row.svelte'
  let { type, genre }: PageProps['genre'] = $props()
  const rows = $derived(catalogs(type, { genre }))
</script>

<div class="vt-content scroller flex h-full flex-col gap-4 py-12">
  <h1 class="px-(--gutter) font-display text-6xl uppercase">{t(genre)}</h1>
  {#each rows as catalog (catalog.key)}<Row {catalog} hideEmpty />{/each}
</div>
