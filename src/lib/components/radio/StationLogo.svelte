<script lang="ts">
  import type { Station } from '$lib/types'
  import { hueOf, initials } from '$lib/utils/radio'

  let { station, class: extra = '' }: { station: Station; class?: string } = $props()
  // Many have no logo in the directory: their website often has one.
  const SMALLEST = 48 // px: below, the icon of a website is only a blur
  const sources = $derived([
    ...(station.logo ? [station.logo] : []),
    ...(station.site ? [`${station.site}/apple-touch-icon.png`, `${station.site}/favicon.ico`] : []),
  ])
  let failed = $state.raw<string[]>([])
  const src = $derived(sources.find((s) => !failed.includes(s)))
  let ready = $state<string>()
  function loaded(e: Event) {
    if (src !== station.logo && (e.currentTarget as HTMLImageElement).naturalWidth < SMALLEST) pass()
    else ready = src
  }
  const pass = () => src && (failed = [...failed, src])
</script>

<span
  class="relative grid aspect-square place-items-center overflow-hidden rounded-box {extra}"
  style:background="hsl({hueOf(station.name)} 40% 28%)"
>
  <span class="[container-type:size] grid size-full place-items-center" aria-hidden="true"
    ><span class="text-[36cqw] font-extrabold text-white/80">{initials(station.name)}</span></span
  >
  {#if src}
    <!-- On white: most logos are drawn for a white page. -->
    <img
      {src}
      alt=""
      loading="lazy"
      decoding="async"
      class="absolute inset-0 size-full bg-white object-contain p-[8%] {ready === src ? '' : 'opacity-0'}"
      onload={loaded}
      onerror={pass}
    />
  {/if}
</span>
