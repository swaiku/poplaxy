<script lang="ts">
  import { countryName } from '$lib/i18n/format'
  import { push } from '$lib/state/navigation'
  import type { Station } from '$lib/types'
  import StationLogo from './StationLogo.svelte'

  interface Props {
    /** Start of the ids: a station may be in several grids. */
    id: string
    list: Station[]
    onopen?: () => void
    class?: string
  }
  let { id, list, onopen, class: extra = '' }: Props = $props()
  const CASCADE = 12 // cards that come in one after the other
</script>

<section
  class="grid shrink-0 grid-cols-[repeat(auto-fill,9rem)] justify-between gap-x-4 gap-y-6 px-(--gutter) narrow:justify-evenly {extra}"
  data-block-exit="left right"
>
  {#each list as station, i (station.id)}
    <button
      id="{id}-{station.id}"
      class="tile enter w-36 cursor-pointer rounded-box text-left outline-none"
      style="--i:{i % CASCADE}"
      onclick={() => {
        onopen?.()
        push('listen', { station, list })
      }}
    >
      <StationLogo {station} class="w-full" />
      <span class="mt-2 block truncate px-1 text-sm font-semibold">{station.name}</span>
      <span class="block truncate px-1 pb-1 text-xs text-white/60">{station.tags.join(' · ') || countryName(station.country)}</span>
    </button>
  {/each}
</section>
