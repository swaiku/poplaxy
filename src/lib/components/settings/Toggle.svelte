<script lang="ts">
  import Knob from './Knob.svelte'
  let { id, on, label, hint, onclick }: { id: string; on: boolean; label: string; hint: string; onclick: () => void } = $props()
</script>

<button {id} role="switch" aria-checked={on} class="btn h-auto shrink-0 flex-nowrap justify-between rounded-box p-4 text-left" {onclick}>
  <span>
    <span class="block font-semibold">{label}</span>
    <span class="block text-sm font-normal opacity-60">{hint}</span>
  </span>
  <Knob {on} />
</button>
