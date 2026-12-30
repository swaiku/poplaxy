<script lang="ts">
  import type { Meta, Ratings } from '$lib/types'
  import type { Snippet } from 'svelte'
  import { fly } from 'svelte/transition'
  import { t } from '$lib/i18n'
  import { followLink } from '$lib/platform'
  import Score from './Score.svelte'
  import { years } from '$lib/utils/protocol'
  interface Props {
    meta: Meta
    ratings?: Ratings
    age?: number
    /** Whether it is finished. */
    state?: string
    /** Its page on Simkl. */
    simkl?: string
    /** After the ratings. */
    children?: Snippet
  }
  let { meta, ratings = {}, age, state: status, simkl, children }: Props = $props()
  let broken = $state<string>()
  const sources = $derived([
    ...(ratings.mdblist ? [{ name: 'MDBList', url: 'https://mdblist.com' }] : []),
    ...(simkl ? [{ name: 'Simkl', url: simkl }] : []),
  ])
  const info = $derived(
    [
      years(meta),
      meta.runtime,
      (meta.genres ?? meta.genre)
        ?.slice(0, 3)
        .map((g) => t(g))
        .join(', '),
    ].filter(Boolean),
  )
</script>

<div class="vt-title w-full max-w-4xl">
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
        <h1 class="line-clamp-2 max-w-xl pb-1 page-title">{meta.name}</h1>
      {/if}
      <div class="relative flex flex-wrap items-center gap-x-4 gap-y-2 text-sm empty:hidden">
        {#if ratings.score}<Score name="MDBList" value="{ratings.score}/100" />{/if}
        {#if meta.imdbRating}<Score name="IMDb" value={meta.imdbRating} />{/if}
        {#if ratings.tomatoes}<Score
            name="Rotten Tomatoes"
            value="{ratings.tomatoes} %{ratings.audience ? ` · ${t('audience {score} %', { score: ratings.audience })}` : ''}"
          />{/if}
        {#if ratings.metacritic}<Score name="Metacritic" value={ratings.metacritic} />{/if}
        {#if ratings.letterboxd}<Score name="Letterboxd" value="{ratings.letterboxd}/5" />{/if}
        {@render children?.()}
      </div>
      <p class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium text-soft">
        {info.join(' · ')}
        {#if status}<span class="rounded-selector bg-white/15 px-2 py-0.5 text-xs font-semibold">{status}</span>{/if}
        {#if age}<span class="rounded-sm border border-white/40 px-1 text-xs" title={t('Advised from age {age}', { age })}>{age}+</span
          >{/if}
        {#if sources.length}<span class="text-xs text-faint"
            >{t('Data:')}
            {#each sources as { name, url }, i (name)}{i ? ', ' : ''}<a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                tabindex="-1"
                onclick={followLink}>{name}</a
              >{/each}</span
          >{/if}
      </p>
      <p class="line-clamp-3 max-w-xl short:hidden text-sm text-soft">{meta.description ?? ''}</p>
    </div>
  {/key}
</div>
