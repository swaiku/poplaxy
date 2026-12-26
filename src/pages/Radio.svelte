<script lang="ts">
  // Radio stations: the favorites, then those that match the search and the filters.
  import SearchField from '$lib/components/SearchField.svelte'
  import StationFilters from '$lib/components/radio/StationFilters.svelte'
  import StationGrid from '$lib/components/radio/StationGrid.svelte'
  import StationPickers from '$lib/components/radio/StationPickers.svelte'
  import StationResults from '$lib/components/radio/StationResults.svelte'
  import { t } from '$lib/i18n'
  import { app } from '$lib/state/app.svelte'
  import { createStations } from '$lib/state/radio.svelte'
  import { focus } from '$lib/utils/remote'

  let text = $state('')
  let results: HTMLElement
  const stations = createStations(() => text)
</script>

<div class="vt-content below-menu scroller flex flex-col gap-6 pt-6 pb-8 side:pt-10">
  <SearchField
    id="radio-search"
    bind:text
    busy={stations.busy}
    placeholder={t('A radio station…')}
    onsubmit={() => !stations.busy && focus(results.querySelector('button'))}
  />
  <section class="flex shrink-0 flex-wrap items-center justify-center gap-2 px-(--gutter)" data-block-exit="left right">
    <StationFilters {stations} />
  </section>
  {#if !stations.searching && app.radios.length}
    <h2 class="-mb-3 shrink-0 px-(--gutter) text-lg font-bold">{t('Favorite stations')}</h2>
    <StationGrid id="favorite" list={app.radios} />
    <h2 class="-mb-3 shrink-0 px-(--gutter) text-lg font-bold">{t('Most listened to')}</h2>
  {/if}
  <div bind:this={results} class="contents"><StationResults {stations} query={text.trim()} /></div>
</div>
<StationPickers {stations} />
