<script lang="ts">
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import { catalogs, fetchCatalog } from '$lib/state/catalog'
  import type { CardInfo } from '$lib/types'
  import Poster from '../Poster.svelte'
  import Group from './Group.svelte'
  import Toggle from './Toggle.svelte'

  const PREVIEW = 3
  const uid = $props.id()
  const catalog = $derived(catalogs().find((c) => c.ranked) ?? catalogs()[0])
  const infos: { id: CardInfo; label: string; hint: string }[] = [
    { id: 'rank', label: t('Rank'), hint: t('On the first 10 titles of the popular catalogs.') },
    { id: 'release', label: t('New, in cinemas, coming soon'), hint: t('In cinemas: not yet available at home, known with a TMDB key.') },
    { id: 'rating', label: t('IMDb rating'), hint: t('When the catalog knows it.') },
    { id: 'genre', label: t('Genre'), hint: t('The main one.') },
    { id: 'year', label: t('Year'), hint: t('Of release.') },
    { id: 'runtime', label: t('Length'), hint: t('Of the movie, or of an episode.') },
  ]
  const toggle = (id: CardInfo) => {
    const { card } = app.prefs
    setPref('card', card.includes(id) ? card.filter((x) => x !== id) : [...card, id])
  }
</script>

{#if catalog}
  <div class="flex h-54 shrink-0 gap-4 overflow-hidden" inert>
    {#await fetchCatalog(catalog.url) then metas}
      {#each metas.slice(0, PREVIEW) as meta, i (meta.id)}
        <Poster {meta} {i} uid="{uid}-{i}" rank={catalog.ranked ? i + 1 : undefined} />
      {/each}
    {:catch}{''}{/await}
  </div>
{/if}
<Group title={t('Shown on the posters')}>
  {#each infos as { id, label, hint } (id)}
    <Toggle id="card-{id}" on={app.prefs.card.includes(id)} {label} {hint} onclick={() => toggle(id)} />
  {/each}
</Group>
