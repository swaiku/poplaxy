<script lang="ts">
  import type { Stream } from '$lib/types'
  import VoiceBadges from './VoiceBadges.svelte'
  import { describe } from '$lib/player/streams'
  let { stream }: { stream: Stream } = $props()
  const info = $derived(describe(stream))
</script>

{#each info.tags as tag (tag)}<span class="badge badge-sm shrink-0 border-white/20 bg-white/10 font-semibold text-white">{tag}</span>{/each}
<VoiceBadges {stream} />
{#if info.addon}<span class="shrink-0 font-semibold text-white/85">{info.addon}</span>{/if}
<span class="truncate">{info.detail}</span>
