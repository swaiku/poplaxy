<script>
  import { onMount } from 'svelte'
  import { ChevronLeft, ChevronRight } from '@lucide/svelte'
  let { children, class: extra = 'gap-4', el = $bindable() } = $props()
  let left = $state(false)
  let right = $state(false)

  // Une flèche n'existe que s'il reste quelque chose à voir de son côté.
  function measure() {
    left = el.scrollLeft > 8
    right = el.scrollLeft + el.clientWidth < el.scrollWidth - 8
  }
  const page = (dir) => el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' })
  onMount(() => {
    if (window.android) return
    const size = new ResizeObserver(measure)
    const content = new MutationObserver(measure)
    size.observe(el)
    content.observe(el, { childList: true })
    return () => (size.disconnect(), content.disconnect())
  })
</script>

<!-- Rangée horizontale. Les flèches sont pour la souris : la télécommande les ignore (tabindex -1). -->
<div class="group relative">
  <div bind:this={el} class="scroller flex px-(--gutter) py-3 {extra}" onscroll={window.android ? undefined : measure}>{@render children()}</div>
  {#snippet arrow(dir, Icon, side)}
    <button tabindex="-1" aria-hidden="true" class="icon glass absolute top-1/2 z-2 -translate-y-1/2 opacity-0 transition-opacity group-hover:opacity-100 {side}" onclick={() => page(dir)}><Icon /></button>
  {/snippet}
  {#if left}{@render arrow(-1, ChevronLeft, 'left-3')}{/if}
  {#if right}{@render arrow(1, ChevronRight, 'right-3')}{/if}
</div>
