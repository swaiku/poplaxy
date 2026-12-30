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

<div data-modal role="dialog" aria-modal="true" aria-label={label} class="fixed inset-0 z-20 flex items-center justify-center p-(--gutter)">
  <!-- Each fades by itself: inside something that fades, the box would only blur the page at the end. -->
  <button
    tabindex="-1"
    class="veil absolute inset-0 cursor-default"
    aria-hidden="true"
    onclick={onclose}
    transition:fade={{ duration: FADE.quick }}
  ></button>
  <div class="frosted relative flex max-h-full w-full flex-col rounded-3xl {extra}" transition:fade={{ duration: FADE.quick }}>
    {@render children()}
  </div>
</div>
