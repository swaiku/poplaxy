<script lang="ts">
  // A box over the page, which darkens. Going back or a click outside closes it.
  // To be placed outside of .vt-content, or the menu would cover it.
  import { onMount, type Snippet } from 'svelte'
  import { fade } from 'svelte/transition'
  import { closeFirst } from '$lib/state/navigation'
  import { FADE } from '$lib/utils/motion'
  import { focusIfLost } from '$lib/utils/remote'

  interface Props {
    /** Read aloud when it opens. */
    label: string
    onclose: () => void
    /** Size and spacing of the box. */
    class?: string
    children: Snippet
  }
  let { label, onclose, class: extra = '', children }: Props = $props()

  onMount(() => {
    setTimeout(focusIfLost) // after the page, which takes the focus back when it is returned to
    return closeFirst(() => {
      onclose()
      return true
    })
  })
</script>

<div
  data-modal
  role="dialog"
  aria-modal="true"
  aria-label={label}
  class="fixed inset-0 z-20 flex items-center justify-center p-(--gutter)"
  transition:fade={{ duration: FADE.quick }}
>
  <button tabindex="-1" class="absolute inset-0 cursor-default bg-black/70" aria-hidden="true" onclick={onclose}></button>
  <div class="relative flex max-h-full w-full flex-col rounded-3xl border border-white/10 bg-base-200 {extra}">{@render children()}</div>
</div>
