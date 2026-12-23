<script lang="ts">
  import type { Snippet } from 'svelte'
  let { title, hint, children }: { title: string; hint?: string; children: Snippet } = $props()
</script>

<section class="flex flex-col gap-3">
  <div>
    <h2 class="text-lg font-bold">{title}</h2>
    {#if hint}<p class="text-sm text-white/60">{hint}</p>{/if}
  </div>
  <!-- One setting per line. The corners are rounded by the lines: clipping the block would cut the drop-down lists. -->
  <div
    class="rows divide-y divide-white/10 rounded-box border border-white/10 bg-base-200 *:p-2 *:first:rounded-t-[calc(var(--radius-box)-1px)] *:last:rounded-b-[calc(var(--radius-box)-1px)]"
  >
    {@render children()}
  </div>
</section>
