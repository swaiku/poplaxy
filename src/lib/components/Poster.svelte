<script lang="ts">
  import { platform } from '$lib/platform'
  import type { Meta } from '$lib/types'
  import type { Snippet } from 'svelte'
  import { Check, Star } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { app, hasSeen } from '$lib/state/app.svelte'
  import { fetchMeta } from '$lib/state/catalog'
  import { layout } from '$lib/state/layout.svelte'
  import { cardInfo } from '$lib/utils/card'
  import { years } from '$lib/utils/protocol'
  import Score from './Score.svelte'
  import { timer } from '$lib/utils/timer'
  import { push } from '$lib/state/navigation'
  interface Props {
    meta: Meta
    uid: string
    /** Place in the list. */
    i?: number
    /** Place in a popularity list. */
    rank?: number
    /** The card opens in 16:9 when the selection stops on it. */
    wide?: boolean
    /** Next to the selected card: its wide picture gets ready in the background. */
    near?: boolean
    /** Movie featured on the home page; its card stays open. */
    active?: boolean
    /** Countdown of the featured movie. */
    gauge?: Snippet
    onselect?: () => void
    onactive?: () => void
    onopen?: () => void
  }
  let { meta, uid, onselect, onactive, onopen, wide = false, near = false, active, gauge, i = 0, rank }: Props = $props()
  let broken = $state(false)
  let noWide = $state(false)
  let noLogo = $state(false)
  let focused = $state(false)
  // On a phone an open card takes the whole width, and repeats the picture right above it.
  const opens = $derived(wide && !layout.docked)
  const opened = $derived(opens && (active ?? focused))
  function open() {
    focused = true
    onactive?.()
  }
  // The covers of the anime databases are mostly drawings without a title. In a grid, the name is already below.
  const untitled = $derived(wide && /^https:\/\/[^/]*\b(anilist\.co|kitsu\.(app|io))\//.test(meta.poster ?? ''))
  const seen = $derived(hasSeen(meta.id))
  let ready = $state(false)
  const OPENING = 700 // ms: a card that is only crossed does not open
  const opening = timer()
  // The TV takes too long to decode the 1080p picture for a card.
  const background = $derived(
    noWide
      ? undefined
      : platform.slow
        ? meta.background
            ?.replace('metahub.space/background/medium/', 'metahub.space/background/small/')
            .replace('tmdb.org/t/p/w1280/', 'tmdb.org/t/p/w780/')
        : meta.background,
  )

  // Some lists only give a name and a year: the rest is asked when the card comes on screen.
  let details = $state.raw<Meta | null>(null)
  const genres = $derived(meta.genres ?? meta.genre) // maybe translated, unlike those of the details
  const info = $derived(cardInfo({ ...meta, ...details, genres: genres ?? details?.genres ?? details?.genre }, app.prefs.card, rank))
  const badge = $derived(
    info.release === 'cinema'
      ? t('In cinemas')
      : info.rank
        ? t('No. {rank}', { rank: info.rank })
        : info.release === 'new'
          ? t('Just released')
          : info.release === 'soon'
            ? t('Coming soon')
            : '',
  )
  const bare = $derived(
    (!meta.imdbRating && app.prefs.card.includes('rating')) || (!genres && app.prefs.card.some((x) => x === 'genre' || x === 'runtime')),
  )
  function complete(node: HTMLElement) {
    if (!bare) return
    const { type, id } = meta
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      fetchMeta(type, id).then((found) => id === meta.id && (details = found))
    })
    io.observe(node)
    return () => (io.disconnect(), (details = null))
  }
</script>

<!-- wide: see .card in app.css. The poster keeps its size, the wide picture appears on top of it. -->
<button
  {@attach complete}
  id={uid}
  style:--i={Math.min(i, 9)}
  class="tile enter relative shrink-0 cursor-pointer overflow-hidden rounded-box bg-base-300 {wide ? 'card' : ''} {opened
    ? 'open'
    : ''} {wide ? '' : 'aspect-2/3 w-36 docked:w-full'}"
  aria-label={[meta.name, seen && t('Watched'), badge, ...info.line, info.rating && `IMDb ${info.rating}`].filter(Boolean).join(', ')}
  onfocus={() => {
    if (opens) opening.start(open, OPENING)
    onselect?.()
  }}
  onblur={() => {
    opening.clear()
    focused = false
  }}
  onclick={() => {
    onopen?.()
    push('detail', { preview: meta })
  }}
>
  {#if meta.poster && !broken}
    <img
      src={meta.poster}
      alt=""
      loading={platform.slow ? 'eager' : 'lazy'}
      decoding="async"
      class="h-full object-cover {wide && background ? 'absolute top-0 left-1/2 w-36 max-w-none -translate-x-1/2' : 'w-full'}"
      onerror={() => (broken = true)}
    />
  {:else}
    <span class="grid size-full place-items-center p-2 text-center font-semibold">{meta.name}</span>
  {/if}
  <!-- Under the wide picture; without one, it would mix with the title of the open card. -->
  {#if !(wide && opened && !background)}
    <span class="absolute inset-y-0 left-1/2 w-36 -translate-x-1/2 docked:w-full text-xs font-semibold text-white">
      {#if badge}<span
          class="absolute top-0 left-1/2 -translate-x-1/2 rounded-b-lg px-2.5 py-1 whitespace-nowrap {info.rank && info.release !== 'cinema'
            ? 'bg-black/85'
            : 'bg-accent text-accent-content'}">{badge}</span
        >{/if}
      {#if untitled || info.line.length || info.rating}<span
          class="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-x-1.5 bg-linear-to-t from-black/95 via-black/70 to-transparent px-1 text-[0.7rem] pt-10 pb-2"
          >{#if untitled}<span class="line-clamp-3 w-full px-1 text-center text-sm leading-tight font-bold">{meta.name}</span
            >{/if}{#each info.line as text}<span>{text}</span>{/each}{#if info.rating}<span class="flex items-center gap-1"
              ><Star class="size-3 fill-current" />{info.rating}</span
            >{/if}</span
        >{/if}
    </span>
  {/if}
  {#if gauge && !opens}<span class="absolute inset-x-2 bottom-1 h-1 overflow-hidden rounded-full bg-white/25">{@render gauge()}</span>{/if}
  {#if opens && (near || opened)}
    <span class="wide absolute inset-y-0 left-1/2 w-96 -translate-x-1/2 {opened && (ready || !background) ? '' : 'opacity-0'}">
      {#if background}<img
          src={background}
          alt=""
          decoding="async"
          class="size-full object-cover"
          onload={() => (ready = true)}
          onerror={() => (noWide = true)}
        />{/if}
      <span
        class="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-linear-to-t from-black/90 to-transparent p-4 pt-12 text-left {gauge
          ? 'pb-6'
          : ''} text-sm font-semibold"
      >
        {#if meta.logo && !noLogo}<img
            src={meta.logo}
            alt=""
            decoding="async"
            class="h-14 max-w-56 object-contain object-left-bottom"
            onerror={() => (noLogo = true)}
          />{:else}<span class="truncate">{meta.name}</span>{/if}
        <span class="flex shrink-0 flex-col items-end gap-1 font-normal text-white/70"
          >{#if info.release === 'cinema'}<span class="font-semibold text-accent">{t('In cinemas')}</span>{/if}{#if meta.imdbRating}<Score
              name="IMDb"
              value={meta.imdbRating}
            />{/if}{years(meta)}</span
        >
      </span>
      {#if gauge}
        <span class="absolute inset-x-4 bottom-2.5 h-1 overflow-hidden rounded-full bg-white/25">{@render gauge()}</span>
      {/if}
    </span>
  {/if}
  {#if seen}<span class="absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-black/80"><Check class="size-4" /></span>{/if}
</button>
