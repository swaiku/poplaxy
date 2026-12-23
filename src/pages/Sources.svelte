<script lang="ts">
  import { t } from '$lib/i18n'
  import type { PageProps, StreamResult } from '$lib/types'
  import { tick, untrack } from 'svelte'
  import VoiceBadges from '$lib/components/VoiceBadges.svelte'
  import Backdrop from '$lib/components/Backdrop.svelte'
  import { app } from '$lib/state/app.svelte'
  import { play } from '$lib/state/playback'
  import { focusFirst } from '$lib/utils/remote'
  let { meta, video, request }: PageProps['sources'] = $props()
  import { episodeTag } from '$lib/i18n/format'
  import { pick, describe } from '$lib/player/streams'
  let result = $state.raw<StreamResult>()
  const chosen = $derived(result && pick(result.streams, app.progress.find((e) => e.meta.id === meta.id)?.source))
  untrack(() => request).then(async (r) => {
    result = r
    await tick()
    focusFirst()
  })
</script>

<!-- Same area as the details page, otherwise the transition distorts the content between the two. -->
<Backdrop src={meta.background ?? meta.poster} />
<div class="vt-content scroller absolute inset-0 bg-base-100/70">
  <div class="mx-auto flex max-w-4xl flex-col gap-3 px-4 py-16">
    <h1 class="text-3xl font-extrabold">{meta.name}{video.episode ? ` · ${episodeTag(video)}` : ''}</h1>
    {#if !result}
      <span class="loading loading-spinner loading-xl"></span>
    {:else}
      <p class="text-sm text-white/60">
        {t('{count} playable source(s)', { count: result.streams.length })}{result.skipped
          ? t(', {count} left out (no direct link)', { count: result.skipped })
          : ''}
      </p>
      {#each result.streams as s, i (i)}
        <button
          id="source-{i}"
          style:--i={Math.min(i, 9)}
          class="tile enter relative shrink-0 overflow-hidden cursor-pointer rounded-box border border-white/10 bg-base-200 p-4 text-left"
          onclick={() => play($state.snapshot(meta), $state.snapshot(video), s)}
        >
          <span class="flex flex-wrap items-center gap-2 font-semibold"
            >{s.name ?? 'Source'}<span class="badge badge-sm">{s.addon}</span>{#each describe(s).tags as tag (tag)}<span
                class="badge badge-sm border-white/20 bg-white/10 text-white">{tag}</span
              >{/each}<VoiceBadges stream={s} />{#if s === chosen}<span class="badge badge-sm badge-accent">{t('Chosen by “Play”')}</span
              >{/if}</span
          >
          <span class="block text-sm wrap-anywhere whitespace-pre-line text-white/60">{s.title ?? s.description ?? ''}</span>
        </button>
      {:else}
        <p>
          {result.asked ? t('No playable source for this title.') : t('No addon provides a video for this title. Add one in the settings.')}
        </p>
      {/each}
    {/if}
  </div>
</div>
