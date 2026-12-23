<script lang="ts">
  import Knob from './Knob.svelte'
  let { id, on, label, hint, onclick }: { id: string; on: boolean; label: string; hint?: string; onclick: () => void } = $props()
</script>

<div>
  <button {id} role="switch" aria-checked={on} class="plain flex w-full items-center justify-between gap-4 px-3 py-2" {onclick}>
    <span>
      <span class="block text-base font-semibold">{label}</span>
      {#if hint}<span class="block text-sm font-normal opacity-60">{hint}</span>{/if}
    </span>
    <Knob {on} />
  </button>
</div>
