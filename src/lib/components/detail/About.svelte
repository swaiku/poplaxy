<script lang="ts">
  // People and facts, below the first screen of a details page.
  import { locale, t } from '$lib/i18n'
  import { push } from '$lib/state/navigation'
  import type { Meta, Ratings } from '$lib/types'
  import { seasonOrder } from '$lib/utils/progress'
  import Score from '../Score.svelte'

  interface Props {
    meta: Meta
    ratings?: Ratings
    tagline?: string
    /** The actors are shown with their photo, below. */
    faces?: boolean
  }
  let { meta, ratings = {}, tagline, faces }: Props = $props()
  const isSeries = $derived(meta.type === 'series')
  const episodes = $derived(seasonOrder(meta.videos ?? []))
  const seasons = $derived(new Set(episodes.map((v) => v.season)).size)

  const list = (x?: string | string[]) => [x ?? []].flat().filter(Boolean)
  const date = (d = '') => (Date.parse(d) ? new Date(d).toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' }) : '')
  const people = $derived(
    [
      { role: 'director', label: t('Directed by'), names: list(meta.director) },
      { role: 'writer', label: t('Written by'), names: list(meta.writer) },
      { role: 'cast', label: t('Cast'), names: faces ? [] : list(meta.cast) },
    ].filter((x) => x.names.length),
  )
  const facts = $derived(
    [
      [
        t('Genres'),
        list(meta.genres ?? meta.genre)
          .map((g) => t(g))
          .join(', '),
      ],
      [isSeries ? t('First aired') : t('Released'), date(meta.released)],
      [t('Status'), meta.status === 'Ended' ? t('Ended') : meta.status === 'Continuing' ? t('Ongoing') : ''],
      [t('Seasons'), isSeries && seasons ? t('{seasons} ({episodes} episodes)', { seasons: seasons, episodes: episodes.length }) : ''],
      [t('Runtime'), meta.runtime],
      [t('Country'), meta.country],
      [t('Language'), meta.language],
      [t('Awards'), meta.awards],
    ].filter(([, value]) => value),
  )
  const CUT = 240 // characters that fit in the three lines at the top of the page
</script>

<section class="flex gap-12 px-(--gutter) pt-20 narrow:flex-col narrow:gap-6" aria-labelledby="about-{meta.id}">
  <div class="flex min-w-0 flex-1 flex-col gap-5">
    <h2 id="about-{meta.id}" class="text-lg font-bold">{t('About')}</h2>
    {#if tagline}<p class="max-w-3xl text-lg text-faint italic">{tagline}</p>{/if}
    <!-- At the top of the page, the description is cut to three lines. -->
    {#if (meta.description?.length ?? 0) > CUT}<p class="max-w-3xl text-soft">{meta.description}</p>{/if}
    {#if ratings.trakt || ratings.tmdb || ratings.rogerebert}
      <p class="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {#if ratings.trakt}<Score name="Trakt" value="{ratings.trakt} %" />{/if}
        {#if ratings.tmdb}<Score name="TMDB" value="{ratings.tmdb} %" />{/if}
        {#if ratings.rogerebert}<Score name="RogerEbert" value="{ratings.rogerebert}/4" />{/if}
      </p>
    {/if}
    {#each people as { role, label, names } (role)}
      <div>
        <h3 class="mb-2 text-sm text-faint">{label}</h3>
        <div class="flex flex-wrap gap-2" data-block-exit="left right">
          {#each names as name, i (i)}<button
              id="who-{meta.id}-{role}-{i}"
              class="btn"
              aria-label={t('Search titles with {name}', { name })}
              onclick={() => push('search', { query: name })}>{name}</button
            >{/each}
        </div>
      </div>
    {/each}
  </div>
  <dl class="w-88 shrink-0 self-start rounded-box bg-base-200 px-5 text-sm narrow:w-full">
    {#each facts as [label, value] (label)}
      <div class="flex justify-between gap-6 border-b border-white/10 py-3 last:border-0">
        <dt class="shrink-0 text-faint">{label}</dt>
        <dd class="text-right">{value}</dd>
      </div>
    {/each}
  </dl>
</section>
