<script lang="ts">
  import { genres } from '$lib/state/catalog'
  import { push } from '$lib/state/navigation'
  import Shelf from './Shelf.svelte'
  let { type, class: size = 'px-5 py-2.5 text-xl' }: { type: string; class?: string } = $props()
  const uid = $props.id()
</script>

<Shelf>
  {#each genres(type) as genre, i (genre)}
    <button
      id="{uid}-{genre}"
      style:--i={Math.min(i, 9)}
      class="tile enter relative shrink-0 cursor-pointer rounded-box border border-white/10 bg-base-200 font-display uppercase {size}"
      onclick={() => push('genre', { type, genre })}>{genre}</button
    >
  {/each}
</Shelf>
