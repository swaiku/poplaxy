<script>
  import { fly } from 'svelte/transition'
  let { meta } = $props()
  let broken = $state()
  const info = $derived([meta.releaseInfo, meta.runtime, (meta.genres ?? meta.genre)?.slice(0, 3).join(', ')].filter(Boolean))
</script>

<div class="vt-title w-[min(36rem,100vw-2*var(--gutter))]">
  {#key meta.id}
    <div class="flex flex-col gap-3" in:fly={{ y: 14, duration: 280 }}>
      {#if meta.logo && broken !== meta.logo}
        <img src={meta.logo} alt={meta.name} class="h-24 max-w-[min(28rem,100%)] short:h-14 object-contain object-left-bottom" onerror={() => (broken = meta.logo)} />
      {:else}
        <h1 class="line-clamp-2 text-5xl narrow:text-3xl font-extrabold tracking-tight">{meta.name}</h1>
      {/if}
      <p class="flex items-center gap-2 text-sm font-medium text-white/80">
        {#if meta.imdbRating}<span class="badge badge-sm badge-outline">★ {meta.imdbRating}</span>{/if}
        {info.join(' · ')}
      </p>
      <p class="line-clamp-3 max-w-xl short:hidden text-sm text-white/70">{meta.description ?? ''}</p>
    </div>
  {/key}
</div>
