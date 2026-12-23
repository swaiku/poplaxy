<script lang="ts">
  import type { Meta, Ratings } from '$lib/types'
  import { fly } from 'svelte/transition'
  import { t } from '$lib/i18n'
  import { openLink } from '$lib/platform'
  import Score from './Score.svelte'
  import { years } from '$lib/utils/protocol'
  interface Props {
    meta: Meta
    ratings?: Ratings
    age?: number
    /** Whether it is finished. */
    state?: string
  }
  let { meta, ratings = {}, age, state: status }: Props = $props()
  let broken = $state<string>()
  const info = $derived([years(meta), meta.runtime, (meta.genres ?? meta.genre)?.slice(0, 3).join(', ')].filter(Boolean))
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
        <h1 class="line-clamp-2 max-w-xl pb-1 text-5xl narrow:text-3xl font-extrabold tracking-tight">{meta.name}</h1>
      {/if}
      <p class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm empty:hidden">
        {#if ratings.score}<Score name="MDBList" value="{ratings.score}/100" />{/if}
        {#if meta.imdbRating}<Score name="IMDb" value={meta.imdbRating} />{/if}
        {#if ratings.tomatoes}<Score
            name="Rotten Tomatoes"
            value="{ratings.tomatoes} %{ratings.audience ? ` · ${t('audience {score} %', { score: ratings.audience })}` : ''}"
          />{/if}
        {#if ratings.metacritic}<Score name="Metacritic" value={ratings.metacritic} />{/if}
        {#if ratings.letterboxd}<Score name="Letterboxd" value="{ratings.letterboxd}/5" />{/if}
      </p>
      <p class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium text-white/80">
        {info.join(' · ')}
        {#if status}<span class="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">{status}</span>{/if}
        {#if age}<span class="rounded-sm border border-white/40 px-1 text-xs" title={t('Advised from age {age}', { age })}>{age}+</span
          >{/if}
        {#if ratings.mdblist}<a
            class="text-xs text-white/50"
            href="https://mdblist.com"
            target="_blank"
            rel="noopener noreferrer"
            tabindex="-1"
            onclick={(e) => {
              if (openLink(e.currentTarget.href)) e.preventDefault()
            }}>{t('Data via MDBList')}</a
          >{/if}
      </p>
      <p class="line-clamp-3 max-w-xl short:hidden text-sm text-white/70">{meta.description ?? ''}</p>
    </div>
  {/key}
</div>
