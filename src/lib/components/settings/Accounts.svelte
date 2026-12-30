<script lang="ts">
  import { platform } from '$lib/platform'
  import { simkl } from '$lib/state/simkl.svelte'
  import Discord from './Discord.svelte'
  import Simkl from './Simkl.svelte'
</script>

{#if simkl.available}<Simkl />{/if}
{#if platform.discord}<Discord />{/if}
