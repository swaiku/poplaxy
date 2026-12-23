<script lang="ts">
  // Whole catalogs in one grid, a title of each in turn, loaded while scrolling.
  import { t } from '$lib/i18n'
  import type { CatalogView, Meta } from '$lib/types'
  import { tick, untrack } from 'svelte'
  import { fetchCatalog } from '$lib/state/catalog'
  import { focusIfLost } from '$lib/utils/remote'
  import { mergeResults } from '$lib/utils/search'
  import Grid from './Grid.svelte'

  /** Read once: use {#key} to show others. */
  let { catalogs }: { catalogs: CatalogView[] } = $props()
  // `received`: what the addon counts, titles given twice included.
  let sources = untrack(() => catalogs).map((catalog) => ({ catalog, received: 0, pages: 0, seen: new Set<string>() }))
  // shortcut: every title loaded stays in the page, only draw those on screen if a TV slows down after a few hundred
  let metas = $state.raw<Meta[]>([])
  let busy = $state(false)
  let failed = $state(false)
  let done = $state(!sources.length)

  async function load() {
    if (busy || done) return
    busy = true
    failed = false
    const asked = sources
    const pages = await Promise.allSettled(
      asked.map(({ catalog, received, pages }) => fetchCatalog(received && catalog.page ? catalog.page(received, pages) : catalog.url)),
    )
    // One that fails is asked again with the next page of the others.
    sources = asked.filter((source, i) => {
      const page = pages[i]
      if (page.status === 'rejected') return true
      const fresh = page.value.some((m) => !source.seen.has(m.id))
      page.value.forEach((m) => source.seen.add(m.id))
      source.received += page.value.length
      source.pages++
      return source.catalog.page && fresh // some addons ignore the place asked for and always give their first page
    })
    failed = pages.every((p) => p.status === 'rejected')
    done = !sources.length
    const next = mergeResults(
      pages.map((p) => (p.status === 'fulfilled' ? p.value : [])),
      '',
    )
    metas = mergeResults([[...metas, ...next]], '')
    await tick()
    focusIfLost()
    busy = false
  }

  // Watched again after each page: it may still be close to the screen.
  function more(node: HTMLElement) {
    void metas
    const io = new IntersectionObserver(([e]) => e.isIntersecting && load(), { root: node.closest('.scroller'), rootMargin: '100%' })
    io.observe(node)
    return () => io.disconnect()
  }
</script>

<Grid
  {metas}
  ranked={catalogs.length === 1 && catalogs[0].ranked}
  class="grid! grid-cols-[repeat(auto-fill,9rem)] justify-between px-(--gutter) narrow:justify-evenly"
/>
{#if failed}
  <button id="catalog-retry" class="btn shrink-0 self-center" onclick={load}>{t('Loading failed, try again')}</button>
{:else if !done}
  <div {@attach more} class="grid h-16 shrink-0 place-items-center"><span class="loading loading-spinner loading-lg"></span></div>
{:else if !metas.length}
  <p class="px-(--gutter) text-white/60">{t('Nothing here.')}</p>
{/if}
