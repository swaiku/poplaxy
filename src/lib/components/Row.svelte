<script module lang="ts">
  // TV: rows get ready long before they are visible, but one at a time.
  let queue: Promise<unknown> = Promise.resolve()
  const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
  const LONGEST_WAIT = 1500
  const PAUSE = 250
  const inTurn = (load: () => Promise<void>) =>
    (queue = queue.then(() => Promise.race([load(), sleep(LONGEST_WAIT)])).then(() => sleep(PAUSE)))
</script>

<script lang="ts">
  import { platform } from '$lib/platform'
  import { t } from '$lib/i18n'
  import type { CatalogView, Meta } from '$lib/types'
  import { tick, untrack, type Snippet } from 'svelte'
  import { fetchCatalog, ownList } from '$lib/state/catalog'
  import { layout } from '$lib/state/layout.svelte'
  import { focusIfLost, slide } from '$lib/utils/remote'
  import { push } from '$lib/state/navigation'
  import { rankAt } from '$lib/utils/card'
  import { timer } from '$lib/utils/timer'
  import { ChevronRight, LayoutGrid } from '@lucide/svelte'
  import Shelf from './Shelf.svelte'
  import Poster from './Poster.svelte'
  interface Props {
    catalog: CatalogView
    /** Id of a title to leave out. */
    without?: string
    onload?: (metas: Meta[]) => void
    /** Place of the featured movie, whose card stays open. */
    spot?: number
    gauge?: Snippet
    hideEmpty?: boolean
    class?: string
    snap?: 'start' | 'end'
  }
  let { catalog, without, onload, spot = $bindable(), gauge, hideEmpty = false, class: size = 'h-68', snap }: Props = $props()
  const uid = $props.id()
  let shelf = $state<HTMLElement>()
  let metas = $state.raw<Meta[]>()
  let more = $state(false) // the grid has titles the row does not
  let failed = $state(false)
  const NEIGHBOURS = 2
  const SHOWN = 15 // the rest is in the grid
  const PLACEHOLDERS = 9
  // TV: every poster present slows navigation down, they arrive one by one ahead of the selection.
  const AHEAD = 12
  let limit = $state(platform.slow ? AHEAD : Infinity)
  let at = $state(platform.slow ? 0 : -Infinity) // the cards next to this one prepare their wide picture
  const settling = timer()

  const SETTLED = 750
  function select(i: number) {
    if (i > limit - AHEAD / 3) limit += AHEAD / 2 // key held down
    // Once the card has finished opening, not to slow it down.
    settling.start(() => {
      at = i
      limit = Math.max(limit, i + AHEAD)
    }, SETTLED)
  }

  // The row follows the featured movie, and so does the focus if it was on a card. It stays still where no card opens.
  $effect(() => {
    if (layout.docked || spot === undefined || !metas) return
    const i = spot
    untrack(() => select(i))
    tick().then(() => {
      const card = shelf?.children[i] as HTMLElement | undefined
      if (!card || card === document.activeElement) return
      if (shelf?.contains(document.activeElement)) card.focus({ preventScroll: true })
      slide(card)
    })
  })

  const open = () => push('catalog', { catalog })

  async function load() {
    failed = false
    try {
      const received = await fetchCatalog(catalog.url)
      const all = received.filter((m, i) => m.id !== without && received.findIndex((x) => x.id === m.id) === i) // the seasons of an anime share an id
      metas = all.slice(0, SHOWN)
      more = all.length > SHOWN || (!!catalog.page && all.length > 0)
      await tick()
      focusIfLost()
      onload?.(metas)
    } catch {
      failed = true
    }
  }

  // The row only loads and creates its posters when it gets close to the screen.
  function near(node: HTMLElement) {
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        io.disconnect()
        if (platform.slow) inTurn(load)
        else load()
      },
      { root: node.closest('.scroller'), rootMargin: platform.slow ? '400%' : '100%' },
    )
    io.observe(node)
    return () => io.disconnect()
  }
</script>

{#if !(hideEmpty && metas?.length === 0)}
  <section {@attach near} class={size} data-snap={snap} data-block-exit="left right">
    <!-- For the mouse and the fingers: the remote would stop on it between two rows (tabindex -1), it has the last card instead. -->
    <h2 class="px-(--gutter) text-lg font-bold">
      <button tabindex="-1" class="group/title flex cursor-pointer items-center gap-1 outline-none" title={t('See all')} onclick={open}
        >{catalog.title}<ChevronRight class="size-5 opacity-50 transition-transform group-hover/title:translate-x-1" /></button
      >
    </h2>
    <Shelf bind:el={shelf}>
      {#if failed}
        <button id="{uid}-retry" class="btn btn-lg mt-20" onclick={load}>{t('Loading failed, try again')}</button>
      {:else if metas}
        {#each metas.slice(0, limit) as meta, i (i)}<Poster
            wide
            {meta}
            {i}
            uid="{uid}-{i}"
            rank={rankAt(i, catalog.ranked)}
            within={ownList(catalog.url)}
            near={Math.abs(i - at) <= NEIGHBOURS}
            onselect={() => select(i)}
            active={spot === undefined ? undefined : i === spot}
            gauge={i === spot ? gauge : undefined}
            onactive={() => spot !== undefined && (spot = i)}
          />{:else}<p class="text-faint">{t('Nothing here.')}</p>{/each}
        {#if more && limit >= metas.length}<button
            id="{uid}-all"
            class="tile card flex shrink-0 cursor-pointer flex-col items-center justify-center gap-3 rounded-box border border-white/10 bg-base-200 font-semibold"
            aria-label="{t('See all')}, {catalog.title}"
            onclick={open}><LayoutGrid class="size-8 opacity-70" />{t('See all')}</button
          >{/if}
      {:else}
        {#each { length: PLACEHOLDERS }}<div class="skeleton aspect-2/3 w-36 shrink-0"></div>{/each}
      {/if}
    </Shelf>
  </section>
{/if}
