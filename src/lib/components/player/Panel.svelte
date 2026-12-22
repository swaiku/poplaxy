<script lang="ts">
  import type { Snippet } from 'svelte'
  import { fade } from 'svelte/transition'
  let { label, children, footer }: { label: string; children: Snippet; footer?: Snippet } = $props()
</script>

<div
  data-modal
  role="menu"
  aria-label={label}
  class="surface absolute right-6 bottom-34 flex max-h-[min(30rem,100vh-11rem)] w-80 flex-col rounded-3xl p-2 narrow:right-3"
  transition:fade={{ duration: 150 }}
>
  <div class="scroller min-h-0 flex-1 rounded-2xl" data-block-exit="left right">{@render children()}</div>
  {#if footer}
    <div class="mt-1 border-t border-white/15 px-4 pt-3 pb-1 text-xs font-medium text-white/80">{@render footer()}</div>
  {/if}
</div>
