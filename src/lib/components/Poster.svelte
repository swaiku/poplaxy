<script lang="ts">
  import { platform } from '$lib/platform'
  import type { CardInfo, Meta } from '$lib/types'
  import type { Snippet } from 'svelte'
  import { Bookmark, Check, Heart, Star } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { episodeTag, timeLeft } from '$lib/i18n/format'
  import { app, hasSeen } from '$lib/state/app.svelte'
  import { fetchMeta } from '$lib/state/catalog'
  import { layout } from '$lib/state/layout.svelte'
  import { cardInfo } from '$lib/utils/card'
  import { logoOf, wideOf, years } from '$lib/utils/protocol'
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
    /** List of the user it is shown in: its mark would repeat the title of the list. */
    within?: 'watchlist' | 'liked'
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
  let { meta, uid, onselect, onactive, onopen, wide = false, near = false, active, gauge, i = 0, rank, within }: Props = $props()
  let broken = $state(false)
  let noWide = $state<string>() // address of the one that is missing
  let noLogo = $state(false)
  let focused = $state(false)
  // Its details are already in large right above the row.
  const featured = $derived(active !== undefined)
  // On a phone an open card takes the whole width, and repeats the picture right above it.
  const opens = $derived(wide && !layout.docked)
  const opened = $derived(opens && (active ?? focused))
  function open() {
    focused = true
    if (!meta.background || (!featured && (!meta.runtime || !genres || !meta.imdbRating))) ask()
    onactive?.()
  }
  // The covers of the anime databases are mostly drawings without a title. In a grid, the name is already below.
  const untitled = $derived(wide && /^https:\/\/[^/]*\b(anilist\.co|kitsu\.(app|io))\//.test(meta.poster ?? ''))
  const seen = $derived(hasSeen(meta.id))
  let ready = $state(false)
  const OPENING = 700 // ms: a card that is only crossed does not open
  const opening = timer()
  // Some lists only give a name and a year: the rest is asked when the card comes on screen, or when it opens.
  let details = $state.raw<Meta | null>(null)
  const wideUrl = $derived([meta.background, details?.background, wideOf(meta)].find((src) => src && src !== noWide))
  // The TV takes too long to decode the 1080p picture for a card.
  const background = $derived(
    platform.slow
      ? wideUrl
          ?.replace('metahub.space/background/medium/', 'metahub.space/background/small/')
          .replace('tmdb.org/t/p/w1280/', 'tmdb.org/t/p/w780/')
      : wideUrl,
  )

  const logo = $derived(logoOf({ ...meta, logo: meta.logo ?? details?.logo }))
  const genres = $derived(meta.genres ?? meta.genre) // maybe translated, unlike those of the details
  const info = $derived(cardInfo({ ...meta, ...details, genres: genres ?? details?.genres ?? details?.genre }, app.prefs.card, rank))
  const GENRES = 2
  const wideLine = $derived(
    [
      years(meta),
      meta.runtime ?? details?.runtime,
      (genres ?? details?.genres ?? details?.genre)
        ?.slice(0, GENRES)
        .map((g) => t(g))
        .join(', '),
    ]
      .filter(Boolean)
      .join(' · '),
  )
  const rating = $derived(meta.imdbRating ?? details?.imdbRating)
  const started = $derived(app.progress.find((e) => e.meta.id === meta.id && !e.waiting && e.pos && e.dur > e.pos))
  const shows = (info: CardInfo) => app.prefs.card.includes(info)
  const isThis = ({ id }: { id: string }) => id === meta.id
  const listed = $derived(within !== 'watchlist' && app.watchlist.some(isThis))
  const liked = $derived(within !== 'liked' && shows('mine') && app.liked.some(isThis))
  const mark = $derived(shows('mine') ? app.ratings.find(isThis)?.rating : undefined)
  const bar = $derived(shows('progress') && !gauge ? started : undefined)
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
  const badgeLook = $derived(info.rank && info.release !== 'cinema' ? 'bg-black/85' : 'bg-accent text-accent-content')
  const bare = $derived(
    (!meta.imdbRating && shows('rating')) ||
      (!genres && (shows('genre') || shows('runtime'))) ||
      (meta.type === 'series' && !meta.videos && shows('seasons')),
  )
  function ask() {
    const { type, id } = meta
    if (!details) fetchMeta(type, id).then((found) => id === meta.id && (details = found))
  }
  $effect(() => {
    void meta.id
    return () => (details = null)
  })
  function complete(node: HTMLElement) {
    if (!bare) return
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      ask()
    })
    io.observe(node)
    return () => io.disconnect()
  }
</script>

{#snippet name()}
  {#if logo && !noLogo}<img
      src={logo}
      alt=""
      decoding="async"
      class="h-14 max-w-56 object-contain object-left-bottom"
      onerror={() => (noLogo = true)}
    />{:else}<span class="max-w-full truncate {featured ? '' : 'text-lg'} font-semibold">{meta.name}</span>{/if}
{/snippet}

<!-- wide: see .card in app.css. The poster keeps its size, the wide picture appears on top of it. -->
<button
  {@attach complete}
  id={uid}
  style:--i={Math.min(i, 9)}
  class="tile enter relative shrink-0 cursor-pointer overflow-hidden rounded-box bg-base-300 {wide ? 'card' : ''} {opened
    ? 'open'
    : ''} {wide ? '' : 'aspect-2/3 w-36 docked:w-full'}"
  aria-label={[
    meta.name,
    seen && t('Watched'),
    listed && t('In my list'),
    liked && t('Liked'),
    mark && t('Your rating: {rating} out of 10', { rating: mark }),
    badge,
    ...info.line,
    info.rating && `IMDb ${info.rating}`,
  ]
    .filter(Boolean)
    .join(', ')}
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
      {#if untitled || info.title || info.line.length || info.rating}<span
          class="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-x-1.5 bg-linear-to-t from-black/95 via-black/70 to-transparent px-1 text-[0.7rem] pt-10 {bar
            ? 'pb-3.5'
            : 'pb-2'}"
          >{#if untitled || info.title}<span class="line-clamp-3 w-full px-1 text-center text-sm leading-tight font-bold">{meta.name}</span
            >{/if}{#each info.line as text}<span>{text}</span>{/each}{#if info.rating}<span class="flex items-center gap-1"
              ><Star class="size-3 fill-accent text-accent" />{info.rating}</span
            >{/if}</span
        >{/if}
      {#if bar}<span class="absolute inset-x-2 bottom-1.5 h-1 overflow-hidden rounded-full bg-white/30"
          ><span class="block h-full rounded-full bg-accent" style:width="{(bar.pos / bar.dur) * 100}%"></span></span
        >{/if}
      <span class="absolute top-2 right-2 flex flex-col gap-1 *:grid *:size-6 *:place-items-center *:rounded-full *:bg-black/80">
        {#if listed}<span><Bookmark class="size-3.5 fill-current" /></span>{/if}
        {#if liked}<span><Heart class="size-3.5 fill-current" /></span>{/if}
        {#if mark}<span class="text-accent">{mark}</span>{/if}
      </span>
    </span>
  {/if}
  {#if gauge && !opens}<span class="absolute inset-x-2 bottom-1 h-1 overflow-hidden rounded-full bg-white/25">{@render gauge()}</span>{/if}
  {#if opens && (near || opened)}
    <!-- The picture grows from the middle, like the poster under it; the text stays in its corner. -->
    <span class="wide absolute inset-0 {opened && (ready || !background) ? '' : 'opacity-0'}">
      {#if background}<img
          src={background}
          alt=""
          decoding="async"
          class="absolute left-1/2 h-full w-96 max-w-none -translate-x-1/2 object-cover"
          onload={() => (ready = true)}
          onerror={() => (noWide = wideUrl)}
        />{/if}
      {#if featured}
        <span
          class="absolute bottom-0 left-0 flex w-96 items-end justify-between gap-3 bg-linear-to-t from-black/90 to-transparent p-4 pt-12 text-left {gauge
            ? 'pb-6'
            : ''} text-sm font-semibold"
        >
          {@render name()}
          <span class="flex shrink-0 flex-col items-end gap-1 font-normal text-soft"
            >{#if meta.imdbRating}<Score name="IMDb" value={meta.imdbRating} />{/if}{years(meta)}</span
          >
        </span>
      {:else}
        <span
          class="absolute bottom-0 left-0 flex w-96 flex-col items-start gap-2 bg-linear-to-t from-black/95 via-black/75 to-transparent p-4 pt-12 text-left text-sm"
        >
          {@render name()}
          <span class="flex w-full items-center gap-2 text-soft empty:hidden"
            >{#if rating}<Score name="IMDb" value={rating} />{/if}{#if wideLine}<span class="truncate">{wideLine}</span>{/if}</span
          >
          {#if started}<span class="flex w-full items-center gap-3 text-xs whitespace-nowrap text-soft"
              >{#if started.video.episode}{episodeTag(started.video)}{/if}<progress
                class="progress progress-accent h-1 flex-1"
                value={started.pos}
                max={started.dur}
              ></progress>{timeLeft(started)}</span
            >{/if}
        </span>
      {/if}
      {#if gauge}
        <span class="absolute inset-x-4 bottom-2.5 h-1 overflow-hidden rounded-full bg-white/25">{@render gauge()}</span>
      {/if}
    </span>
  {/if}
  <!-- In the middle of the closed card: it does not move when the card opens. -->
  {#if badge}<span
      class="absolute top-0 -translate-x-1/2 rounded-b-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap {wide
        ? 'left-18'
        : 'left-1/2'} {badgeLook}">{badge}</span
    >{/if}
  {#if seen}<span class="absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-black/80"><Check class="size-5" /></span>{/if}
</button>
