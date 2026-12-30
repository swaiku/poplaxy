<script lang="ts">
  import type { Snippet } from 'svelte'
  import { ChevronDown } from '@lucide/svelte'
  import { showsMore } from '$lib/utils/overflow'
  import { fade } from 'svelte/transition'
  import { FADE } from '$lib/utils/motion'
  let { label, place = 'above-bar', children }: { label: string; place?: string; children: Snippet } = $props()
</script>

<div
  data-modal
  role="menu"
  aria-label={label}
  class="surface {place} flex max-h-[min(30rem,100vh-11rem)] touch:max-h-[min(30rem,100vh-7.75rem)] w-80 flex-col rounded-3xl p-2"
  transition:fade={{ duration: FADE.panel }}
>
  <h2 class="px-4 py-2 text-sm font-bold">{label}</h2>
  <div {@attach showsMore} class="scroller min-h-0 flex-1 rounded-2xl" data-block-exit="left right">{@render children()}</div>
  <ChevronDown class="more-arrow pointer-events-none absolute bottom-1.5 left-1/2 size-5 -translate-x-1/2 opacity-0 transition-opacity" />
</div>
