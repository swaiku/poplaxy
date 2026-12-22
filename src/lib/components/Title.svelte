<script lang="ts">
  import type { Meta, Ratings } from '$lib/types'
  import { fly } from 'svelte/transition'
  import Score from './Score.svelte'
  import { years } from '$lib/utils/protocol'
  let { meta, ratings = {} }: { meta: Meta; ratings?: Ratings } = $props()
  let broken = $state<string>()
  const info = $derived([years(meta), meta.runtime, (meta.genres ?? meta.genre)?.slice(0, 3).join(', ')].filter(Boolean))
</script>

<div class="vt-title w-full max-w-xl">
  {#key meta.id}
    <div class="flex flex-col gap-3" in:fly={{ y: 14, duration: 280 }}>
      {#if meta.logo && broken !== meta.logo}
        <img
          src={meta.logo}
          alt={meta.name}
          class="h-24 max-w-[min(28rem,100%)] short:h-14 object-contain object-left-bottom"
          onerror={() => (broken = meta.logo)}
        />
      {:else}
        <h1 class="line-clamp-2 pb-1 text-5xl narrow:text-3xl font-extrabold tracking-tight">{meta.name}</h1>
      {/if}
      <p class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium text-white/80">
        {#if meta.imdbRating}<Score name="IMDb" value={meta.imdbRating} />{/if}
        {#if ratings.tomatoes}<Score name="Rotten Tomatoes" value="{ratings.tomatoes} %" />{/if}
        {#if ratings.metacritic}<Score name="Metacritic" value={ratings.metacritic} />{/if}
        {info.join(' · ')}
      </p>
      <p class="line-clamp-3 max-w-xl short:hidden text-sm text-white/70">{meta.description ?? ''}</p>
    </div>
  {/key}
</div>
