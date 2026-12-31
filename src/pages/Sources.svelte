<script lang="ts">
  import { t } from '$lib/i18n'
  import type { PageProps, Stream, StreamResult } from '$lib/types'
  import { tick, untrack } from 'svelte'
  import VoiceBadges from '$lib/components/VoiceBadges.svelte'
  import Backdrop from '$lib/components/Backdrop.svelte'
  import { ExternalLink } from '@lucide/svelte'
  import { openPlatform, platform } from '$lib/platform'
  import { app } from '$lib/state/app.svelte'
  import { play } from '$lib/state/playback'
  import { focusFirst } from '$lib/utils/remote'
  let { meta, video, request }: PageProps['sources'] = $props()
  import { episodeTag } from '$lib/i18n/format'
  import { pick, describe } from '$lib/player/streams'
  let result = $state.raw<StreamResult>()
  // TV: laying out a hundred sources at once takes a second, they arrive ahead of the selection.
  const AHEAD = 12
  let limit = $state(platform.slow ? AHEAD : Infinity)
  // "Subscription, Rent, Buy"
  const offers = (s: Stream) =>
    (s.title ?? '')
      .split(', ')
      .map((x) => t(x))
      .join(' · ')
  const chosen = $derived(result && pick(result.streams, app.progress.find((e) => e.meta.id === meta.id)?.source))
  untrack(() => request).then(async (r) => {
    result = r
    await tick()
    focusFirst()
  })
</script>

<!-- Same area as the details page, otherwise the transition distorts the content between the two. -->
<Backdrop src={meta.background ?? meta.poster} tints />
<!-- On a phone, the shadow carries the veil up under the bar of the system. -->
<div class="vt-content scroller absolute inset-0 bg-base-100/70 shadow-[0_calc(-1*var(--safe-top))_0_--alpha(var(--color-base-100)/70%)]">
  <div class="mx-auto flex max-w-4xl flex-col gap-3 px-4 py-16 touch:px-(--gutter)">
    <h1 class="page-title">{meta.name}{video.episode ? ` · ${episodeTag(video)}` : ''}</h1>
    {#if !result}
      <span class="loading loading-spinner loading-xl"></span>
    {:else}
      {#if result.links.length}
        <h2 class="mt-2 text-lg font-bold">{t('On the streaming platforms')}</h2>
        <div class="mb-4 grid grid-cols-3 gap-3 narrow:grid-cols-1">
          {#each result.links as link, i (i)}
            <button
              id="platform-{i}"
              class="tile flex cursor-pointer items-center justify-between gap-3 rounded-box border border-white/10 bg-base-200 p-4 text-left"
              onclick={() => openPlatform(link)}
            >
              <span class="min-w-0">
                <span class="block truncate font-semibold">{link.name}</span>
                <span class="block truncate text-sm text-faint">{offers(link)}</span>
              </span>
              <ExternalLink class="size-5 shrink-0 text-faint" />
            </button>
          {/each}
        </div>
      {/if}
      {#if result.streams.length || result.skipped}
        <p class="text-sm text-faint">
          {t('{count} playable source|{count} playable sources', { count: result.streams.length })}{result.skipped
            ? t(', {count} left out (no direct link)', { count: result.skipped })
            : ''}
        </p>
      {/if}
      {#each result.streams.slice(0, limit) as s, i (i)}
        <button
          id="source-{i}"
          data-first={!i || undefined}
          style:--i={Math.min(i, 9)}
          class="tile enter relative shrink-0 overflow-hidden cursor-pointer rounded-box border border-white/10 bg-base-200 p-4 text-left"
          onfocus={() => (limit = Math.max(limit, i + AHEAD))}
          onclick={() => play($state.snapshot(meta), $state.snapshot(video), s)}
        >
          <span class="flex flex-wrap items-center gap-2 font-semibold wrap-anywhere"
            >{s.name ?? 'Source'}<span class="badge badge-sm">{s.addon}</span>{#each describe(s).tags as tag (tag)}<span
                class="badge badge-sm border-white/20 bg-white/10 text-white">{tag}</span
              >{/each}<VoiceBadges stream={s} />{#if s === chosen}<span class="badge badge-sm badge-accent">{t('Chosen by “Play”')}</span
              >{/if}</span
          >
          <span class="block text-sm wrap-anywhere whitespace-pre-line text-faint">{s.title ?? s.description ?? ''}</span>
        </button>
      {:else}
        <p>
          {result.asked ? t('No playable source for this title.') : t('None of your addons has a video for this title.')}
        </p>
      {/each}
    {/if}
  </div>
</div>
