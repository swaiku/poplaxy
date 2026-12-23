<script lang="ts">
  // A whole catalog in a grid, opened from its row.
  import type { PageProps } from '$lib/types'
  import Endless from '$lib/components/Endless.svelte'

  let { catalog }: PageProps['catalog'] = $props()
</script>

<div class="vt-content scroller flex h-full flex-col gap-8 pt-20 pb-12">
  <h1 class="px-(--gutter) text-4xl font-extrabold tracking-tight">{catalog.title}</h1>
  <Endless catalogs={[catalog]} />
</div>
