<script>
  import { push } from './lib/store.svelte.js'
  let { meta, uid, onselect, onopen, i = 0 } = $props()
  let broken = $state(false)
</script>

<button id={uid} style="--i:{Math.min(i, 9)}" class="tile enter relative aspect-2/3 w-36 shrink-0 cursor-pointer overflow-hidden rounded-box bg-base-300" aria-label={meta.name} onfocus={() => onselect?.(meta)} onclick={() => {
    onopen?.()
    push('detail', { preview: meta })
  }}>
  {#if meta.poster && !broken}
    <img src={meta.poster} alt="" loading="lazy" decoding="async" class="size-full object-cover" onerror={() => (broken = true)} />
  {:else}
    <span class="grid size-full place-items-center p-2 text-center font-semibold">{meta.name}</span>
  {/if}
</button>
