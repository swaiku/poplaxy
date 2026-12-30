<script lang="ts" generics="T extends string">
  // Several choices that need no explanation, on as few lines as possible.
  import { Check } from '@lucide/svelte'
  import type Torii from '../Torii.svelte'
  interface Props {
    /** Start of the id of each button. */
    id: string
    label: string
    items: readonly { id: T; label: string; icon?: typeof Check | typeof Torii }[]
    isOn: (id: T) => boolean
    ontoggle: (id: T) => void
  }
  let { id, label, items, isOn, ontoggle }: Props = $props()
</script>

<div role="group" aria-label={label} class="lrud-container" data-block-exit="right">
  <div class="flex flex-wrap gap-2 px-3 py-2">
    {#each items as item (item.id)}
      {const on = $derived(isOn(item.id))}
      <button
        id="{id}-{item.id}"
        role="switch"
        aria-checked={on}
        class="tile flex h-10 cursor-pointer items-center gap-2 rounded-field border px-4 text-sm font-semibold phone:h-12 {on
          ? 'border-accent bg-accent/15'
          : 'border-white/15 text-faint'}"
        onclick={() => ontoggle(item.id)}
        >{#if on}<Check class="size-4 stroke-3 text-accent" />{:else if item.icon}<item.icon class="size-4" />{/if}{item.label}</button
      >
    {/each}
  </div>
</div>
