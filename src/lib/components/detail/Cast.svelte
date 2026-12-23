<script lang="ts">
  // The actors, or the characters of an anime, with their photo. OK shows their other titles, or looks for their name when these are not known.
  import { UserRound } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { push } from '$lib/state/navigation'
  import type { Person } from '$lib/types'
  import Shelf from '../Shelf.svelte'

  let { cast, uid, title = t('Cast') }: { cast: Person[]; uid: string; title?: string } = $props()
</script>

<section data-block-exit="left right">
  <h2 class="px-(--gutter) text-lg font-bold">{title}</h2>
  <Shelf>
    {#each cast as { name, role, photo, titles }, i (i)}
      <button
        id="cast-{uid}-{i}"
        class="tile relative aspect-2/3 w-32 shrink-0 cursor-pointer overflow-hidden rounded-box bg-base-300 text-left"
        aria-label={titles && role ? t('{name}, {role}, other titles', { name, role }) : t('Search titles with {name}', { name })}
        onclick={() => (titles ? push('catalog', { catalog: titles }) : push('search', { query: name }))}
      >
        {#if photo}<img src={photo} alt="" loading="lazy" decoding="async" class="size-full object-cover" />
        {:else}<UserRound class="mx-auto mt-14 size-12 opacity-30" />{/if}
        <span class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/95 via-black/75 to-transparent p-2.5 pt-10 text-xs">
          <span class="line-clamp-2 font-semibold">{name}</span>
          {#if role}<span class="block truncate text-white/70">{role}</span>{/if}
        </span>
      </button>
    {/each}
  </Shelf>
</section>
