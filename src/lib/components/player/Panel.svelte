<script lang="ts">
  import type { Snippet } from 'svelte'
  import { fade } from 'svelte/transition'
  let { label, children }: { label: string; children: Snippet } = $props()
</script>

<div
  data-modal
  role="menu"
  aria-label={label}
  class="surface above-bar flex max-h-[min(30rem,100vh-11rem)] w-80 flex-col rounded-3xl p-2"
  transition:fade={{ duration: 150 }}
>
  <div class="scroller min-h-0 flex-1 rounded-2xl" data-block-exit="left right">{@render children()}</div>
</div>
