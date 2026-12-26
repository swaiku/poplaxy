<script lang="ts">
  // The choices of the filters. To be placed outside of .vt-content, like Picker.
  import { tick } from 'svelte'
  import { t } from '$lib/i18n'
  import { fetchCountries, fetchLanguages, type Stations } from '$lib/state/radio.svelte'
  import { focus } from '$lib/utils/remote'
  import Picker from '../Picker.svelte'
  import { GENRES } from './genres'

  let { stations }: { stations: Stations } = $props()
  function onclose() {
    const id = `radio-${stations.picking}`
    stations.picking = undefined
    tick().then(() => focus(document.getElementById(id)))
  }
</script>

{#if stations.picking === 'country'}
  {#await fetchCountries().catch(() => []) then countries}
    <Picker
      label={t('Country')}
      options={[['', t('All countries')], ...countries]}
      value={stations.country}
      onpick={(v) => (stations.country = v)}
      {onclose}
    />
  {/await}
{:else if stations.picking === 'language'}
  {#await fetchLanguages().catch(() => []) then languages}
    <Picker
      label={t('Language')}
      options={[[undefined, t('All languages')], ...languages]}
      value={stations.language}
      onpick={(v) => (stations.language = v)}
      {onclose}
    />
  {/await}
{:else if stations.picking === 'genre'}
  <Picker
    label={t('Genre')}
    options={[[undefined, t('All genres')], ...GENRES]}
    value={stations.genre}
    onpick={(v) => (stations.genre = v)}
    {onclose}
  />
{/if}
