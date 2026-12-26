<script lang="ts">
  import { t } from '$lib/i18n'
  import { countryName } from '$lib/i18n/format'
  import { languageName, type StationFilterName, type Stations } from '$lib/state/radio.svelte'
  import FilterButton from '../FilterButton.svelte'
  import { GENRES } from './genres'

  let { stations }: { stations: Stations } = $props()
</script>

{#snippet filter(id: StationFilterName, name: string, label: string)}
  <FilterButton id="radio-{id}" {name} {label} on={!!stations[id]} open={stations.picking === id} onclick={() => (stations.picking = id)} />
{/snippet}

{@render filter('country', t('Country'), countryName(stations.country) ?? t('All countries'))}
{@render filter('language', t('Language'), stations.language ? languageName(stations.language) : t('All languages'))}
{@render filter('genre', t('Genre'), GENRES.find(([tag]) => tag === stations.genre)?.[1] ?? t('All genres'))}
