<script lang="ts">
  import { platform } from '$lib/platform'
  import { tintFrom } from '$lib/state/tint.svelte'
  import { untrack } from 'svelte'
  import { fade } from 'svelte/transition'
  import { FADE } from '$lib/utils/motion'
  import { preload } from '$lib/utils/picture'
  /** `tints`: the app takes the color of the picture. */
  let { src, hidden = false, tints = false }: { src?: string; hidden?: boolean; tints?: boolean } = $props()
  // Already cached when coming from the home page: set right away so that the transition is continuous.
  // A tab does not know its picture yet: it starts with the one of the tab it replaces, rather than in the dark.
  const replaced = () => [...document.querySelectorAll('.vt-backdrop:not(.opacity-0) img')].at(-1)?.getAttribute('src') ?? undefined
  const initial = untrack(() => src) ?? replaced()
  let shown = $state(initial)
  tintFrom(() => (tints ? shown : undefined))

  const AFTER_CARD = 450 // ms: on the TV, after the card has opened and not during
  const AFTER_SCROLL = 180
  const LONGEST_LOAD = 400
  // The picture is only set once decoded, and not while scrolling fast.
  $effect(() => {
    const url = src
    const t = setTimeout(
      async () => {
        if (url === shown) return
        if (!url) return (shown = undefined)
        const loading = preload(url)
        // Slow network: an empty background is better than the picture of the previous title.
        setTimeout(() => url === src && shown !== url && (shown = undefined), LONGEST_LOAD)
        const ok = await loading
        if (url === src) shown = ok ? url : undefined
      },
      platform.slow ? AFTER_CARD : src && shown === initial ? 0 : AFTER_SCROLL, // the first picture does not wait
    )
    return () => clearTimeout(t)
  })
</script>

<div class="vt-backdrop absolute inset-0 transition-opacity duration-300 {hidden ? 'opacity-0' : ''}">
  <div class="absolute top-0 right-0 h-[80%] w-[80%] overflow-hidden narrow:h-[60%] narrow:w-full touch:w-full">
    <!-- A list rather than a key around an if, which would cut from one picture to the next without the fade. -->
    {#each shown ? [shown] : [] as url (url)}
      <img
        src={url}
        alt=""
        class="absolute inset-0 size-full object-cover object-top {url === initial ? '' : 'settle'}"
        transition:fade={{ duration: FADE.picture }}
      />
    {/each}
    <div class="absolute inset-0 bg-linear-to-r from-base-100 via-base-100/40 to-transparent"></div>
    <div class="absolute inset-0 bg-linear-to-t from-base-100 via-base-100/30 to-transparent"></div>
  </div>
</div>
