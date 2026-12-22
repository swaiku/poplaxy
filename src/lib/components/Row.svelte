<script module lang="ts">
  // TV: rows get ready long before they are visible, but one at a time.
  let queue: Promise<unknown> = Promise.resolve()
  const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
  const inTurn = (load: () => Promise<void>) => (queue = queue.then(() => Promise.race([load(), sleep(1500)])).then(() => sleep(250)))
</script>

<script lang="ts">
  import { platform } from '$lib/platform'
  import { t } from '$lib/i18n'
  import type { Catalog, Meta } from '$lib/types'
  import { tick, untrack, type Snippet } from 'svelte'
  import { fetchCatalog } from '$lib/state/catalog'
  import { focusIfLost, slide } from '$lib/utils/remote'
  import Shelf from './Shelf.svelte'
  import Poster from './Poster.svelte'
  interface Props {
    catalog: Pick<Catalog, 'title' | 'url'>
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
  let failed = $state(false)
  // TV: every poster present slows navigation down, they arrive one by one ahead of the selection.
  let limit = $state(platform.slow ? 12 : Infinity)
  let at = $state(platform.slow ? 0 : -9) // the cards next to this one prepare their wide picture
  let timer: ReturnType<typeof setTimeout> | undefined

  function select(i: number) {
    if (i > limit - 4) limit += 6 // key held down
    clearTimeout(timer)
    // Once the card has finished opening, not to slow it down.
    timer = setTimeout(() => {
      at = i
      limit = Math.max(limit, i + 12)
    }, 750)
  }

  // The row follows the featured movie, and so does the focus if it was on a card.
  $effect(() => {
    if (spot === undefined || !metas) return
    const i = spot
    untrack(() => select(i))
    tick().then(() => {
      const card = shelf?.children[i] as HTMLElement | undefined
      if (!card || card === document.activeElement) return
      if (shelf?.contains(document.activeElement)) card.focus({ preventScroll: true })
      slide(card)
    })
  })

  async function load() {
    failed = false
    try {
      metas = (await fetchCatalog(catalog.url)).filter((m) => m.id !== without)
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
    <h2 class="px-(--gutter) text-lg font-bold">{catalog.title}</h2>
    <Shelf bind:el={shelf}>
      {#if failed}
        <button id="{uid}-retry" class="btn mt-20" onclick={load}>{t('Loading failed, try again')}</button>
      {:else if metas}
        {#each metas.slice(0, limit) as meta, i (i)}<Poster
            wide
            {meta}
            {i}
            uid="{uid}-{i}"
            near={Math.abs(i - at) < 3}
            onselect={() => select(i)}
            active={spot === undefined ? undefined : i === spot}
            gauge={i === spot ? gauge : undefined}
            onactive={() => spot !== undefined && (spot = i)}
          />{:else}<p class="text-white/60">{t('Nothing here.')}</p>{/each}
      {:else}
        {#each { length: 9 }}<div class="skeleton aspect-2/3 w-36 shrink-0"></div>{/each}
      {/if}
    </Shelf>
  </section>
{/if}
