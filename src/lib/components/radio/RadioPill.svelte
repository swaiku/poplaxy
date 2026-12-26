<script lang="ts">
  // The logo of the radio with bars that follow its sound, then what it plays. Its shape is in app.css (.now).
  import { untrack } from 'svelte'
  import { player } from '$lib/player/engine.svelte'
  import { radio } from '$lib/state/listening.svelte'
  import { barsOf } from '$lib/utils/radio'
  import StationLogo from './StationLogo.svelte'

  const BARS = 4
  const COMPARED = 24 // levels, a few seconds
  const station = $derived(radio.station!)

  // How loud it was at the last moments, the present on the right. A browser cannot tell: the bars then move by themselves.
  let levels = $state.raw<number[]>([])
  $effect(() => {
    const { level } = player
    untrack(() => (levels = level === undefined ? [] : [...levels, level].slice(-COMPARED)))
  })
  const bars = $derived(barsOf(levels, BARS))
</script>

<span class="now-body surface">
  <span class="relative block size-8 shrink-0">
    <StationLogo {station} class="w-full rounded-full!" />
    <span
      class="absolute inset-0 flex items-end justify-center gap-[0.12rem] rounded-full bg-black/65 p-2 {radio.live && !levels.length
        ? 'beating'
        : ''}"
    >
      {#each bars as height, i}<i class="beat" style="--i:{i};--height:{radio.live ? height : 0}"></i>{/each}
    </span>
  </span>
  <span class="now-text">
    <span>
      <span class="block truncate px-3 text-sm leading-tight font-semibold">{station.name}</span>
      <span class="block truncate px-3 text-xs leading-tight opacity-70">{radio.song || radio.status}</span>
    </span>
  </span>
</span>
