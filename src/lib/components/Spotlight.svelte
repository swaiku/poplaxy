<script lang="ts">
  import { t } from '$lib/i18n'
  import type { Meta } from '$lib/types'
  import { Play, Info } from '@lucide/svelte'
  import { app } from '$lib/state/app.svelte'
  import { push } from '$lib/state/navigation'
  import { watch } from '$lib/state/playback'
  import type { Snippet } from 'svelte'
  import { usingMouse } from '$lib/utils/remote'
  import Title from './Title.svelte'
  interface Props {
    meta: Meta
    /** Next title, with its countdown: shown here when the row below does not already show them. */
    next?: Meta
    gauge: Snippet
    onnext: () => void
    /** The title must not change right now. */
    held?: boolean
  }
  let { meta, next, gauge, onnext, held = $bindable() }: Props = $props()
  let chosen = $state(false) // the selection is on the buttons: the title does not change just before the press
  let busy = $state(false)
  $effect(() => void (held = chosen || busy))

  const started = $derived(app.progress.some((e) => e.meta.id === meta.id && e.pos))

  async function start() {
    if (busy) return
    busy = true
    await watch($state.snapshot(meta))
    busy = false
  }
</script>

<section
  class="flex shrink-0 flex-wrap items-end justify-between gap-4 px-(--gutter)"
  aria-label={t('Featured')}
  data-snap="end"
  data-block-exit="left right"
>
  <div class="flex min-w-0 flex-col gap-4">
    <Title {meta} />
    <!-- With a mouse, the focus stays on the last hovered button: the pointer is what counts. -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="flex gap-3 self-start"
      onfocusin={() => (chosen ||= !usingMouse())}
      onfocusout={() => (chosen = false)}
      onpointerenter={(e) => (chosen = e.pointerType === 'mouse')}
      onpointerleave={() => (chosen = false)}
    >
      <button id="spot-play" class="btn" aria-busy={busy} onclick={start}>
        {#if busy}<span class="loading loading-spinner size-4"></span>{:else}<Play class="size-4 fill-current" />{/if}{started
          ? t('Resume')
          : t('Play')}
      </button>
      <button id="spot-info" class="btn" onclick={() => push('detail', { preview: meta })}><Info class="size-4" />{t('More info')}</button>
    </div>
  </div>
  {#if next}
    <div class="ml-auto w-52 narrow:w-36">
      <p class="mb-2 text-sm font-semibold text-white/80">{t('Up next')}</p>
      <button
        id="spot-next"
        class="tile relative block aspect-video w-full cursor-pointer overflow-hidden rounded-box bg-base-300"
        aria-label={t('Up next: {name}', { name: next.name })}
        onclick={onnext}
      >
        {#key next.id}
          <img src={next.background} alt="" decoding="async" class="size-full object-cover" />
          <span
            class="absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black/90 to-transparent px-3 pt-8 pb-5 text-left text-sm font-semibold"
            >{next.name}</span
          >
          <span class="absolute inset-x-3 bottom-2.5 h-1 overflow-hidden rounded-full bg-white/25">{@render gauge()}</span>
        {/key}
      </button>
    </div>
  {/if}
</section>
