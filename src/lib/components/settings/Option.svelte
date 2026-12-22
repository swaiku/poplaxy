<script lang="ts">
  import { Check } from '@lucide/svelte'
  let { id, label, on, onclick }: { id: string; label: string; on: boolean; onclick: () => void } = $props()
</script>

<button {id} class="btn" aria-pressed={on} {onclick}>
  {#if on}<span class="badge badge-sm badge-accent px-1.5"><Check class="size-3" /></span>{/if}
  <span class="inline-block first-letter:uppercase">{label}</span>
</button>
