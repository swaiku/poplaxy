<script lang="ts">
  import { platform } from '$lib/platform'
  import { onMount, type Snippet } from 'svelte'
  import { ChevronLeft, ChevronRight } from '@lucide/svelte'
  let { children, class: extra = 'gap-4', el = $bindable() }: { children: Snippet; class?: string; el?: HTMLElement } = $props()
  let left = $state(false)
  let right = $state(false)

  // An arrow only exists when there is something left to see on its side.
  function measure() {
    if (!el) return
    left = el.scrollLeft > 8
    right = el.scrollLeft + el.clientWidth < el.scrollWidth - 8
  }
  const page = (dir: number) => el?.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' })
  onMount(() => {
    if (!platform.pointer || !el) return
    const size = new ResizeObserver(measure)
    const content = new MutationObserver(measure)
    size.observe(el)
    content.observe(el, { childList: true })
    return () => (size.disconnect(), content.disconnect())
  })
</script>

<!-- Horizontal row. The arrows are for the mouse: the remote ignores them (tabindex -1). -->
<div class="group relative">
  <div bind:this={el} class="shelf scroller flex px-(--gutter) py-3 {extra}" onscroll={platform.pointer ? measure : undefined}>
    {@render children()}
  </div>
  {#snippet arrow(dir: number, Icon: typeof ChevronLeft, side: string)}
    <button
      tabindex="-1"
      aria-hidden="true"
      class="icon surface absolute top-1/2 z-2 -translate-y-1/2 opacity-0 transition-opacity group-hover:opacity-100 {side}"
      onclick={() => page(dir)}><Icon /></button
    >
  {/snippet}
  {#if left}{@render arrow(-1, ChevronLeft, 'left-3')}{/if}
  {#if right}{@render arrow(1, ChevronRight, 'right-3')}{/if}
</div>
