<script lang="ts">
  // What was found, loaded while scrolling.
  import { t } from '$lib/i18n'
  import type { Stations } from '$lib/state/radio.svelte'
  import StationGrid from './StationGrid.svelte'

  let { stations, query, onopen }: { stations: Stations; query: string; onopen?: () => void } = $props()

  // Watched again after each page: it may still be close to the screen.
  function more(node: HTMLElement) {
    void stations.list
    const io = new IntersectionObserver(([e]) => e.isIntersecting && stations.loadMore(), {
      root: node.closest('.scroller'),
      rootMargin: '100%',
    })
    io.observe(node)
    return () => io.disconnect()
  }
</script>

{#if stations.list.length}
  <StationGrid id="station" list={stations.list} {onopen} class="transition-opacity {stations.busy ? 'opacity-50' : ''}" />
{:else if !stations.busy && !stations.failed}
  <p class="text-center text-lg text-white/60" role="status">
    {stations.searching ? t('No result for “{query}”.', { query }) : t('No station here.')}
  </p>
{/if}
{#if stations.failed}
  <button id="station-retry" class="btn shrink-0 self-center" onclick={stations.retry}>{t('Loading failed, try again')}</button>
{:else if stations.more || (stations.busy && !stations.list.length)}
  <div {@attach more} class="grid h-16 shrink-0 place-items-center"><span class="loading loading-spinner loading-lg"></span></div>
{:else if stations.searching && stations.narrowed && !stations.busy}
  <button id="station-widen" class="btn shrink-0 self-center" onclick={stations.widen}>{t('Search without the filters')}</button>
{/if}
