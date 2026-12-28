<script lang="ts">
  // The whole app, once it is only a small window over the others. The system draws the buttons on it.
  import { radio } from '$lib/state/listening.svelte'
  import Smoke from './Smoke.svelte'
  import StationLogo from './StationLogo.svelte'

  const station = $derived(radio.station!)
</script>

<div class="fixed inset-0 z-50 flex flex-col items-center justify-center gap-[4vh] bg-base-100 px-[6vw] text-center">
  {#if radio.on}<Smoke {station} />{/if}
  <StationLogo {station} class="w-[42vh]" />
  <p class="relative line-clamp-2 text-[clamp(0.75rem,9vh,1.5rem)] leading-tight font-semibold text-balance">
    {radio.song || station.name}
  </p>
</div>
