<script lang="ts">
  import { t } from '$lib/i18n'
  import type { ProgressEntry } from '$lib/types'
  import { onMount, tick, untrack } from 'svelte'
  import { fade } from 'svelte/transition'
  import { FADE } from '$lib/utils/motion'
  import { Play, RotateCcw, Info, List, CheckCheck, Trash2, ArrowLeft, Eraser, ThumbsDown } from '@lucide/svelte'
  import { platform } from '$lib/platform'
  import { app } from '$lib/state/app.svelte'
  import { fetchStreams } from '$lib/state/catalog'
  import { closeFirst, push } from '$lib/state/navigation'
  import { drop, forget, markWatched, resume } from '$lib/state/playback'
  import { focus, focusFirst } from '$lib/utils/remote'
  interface Props {
    entry: ProgressEntry
    /** Card the menu was opened from. */
    from: HTMLElement
    onclose: () => void
  }
  const props: Props = $props()
  // Copied when opening: the props go away on close, while the selection still has to go back to the card.
  const { entry, from, onclose } = untrack(() => ({ ...props }))
  const { meta, video } = entry
  const series = meta.type === 'series'
  let busy = $state('')
  let removing = $state(false) // the reasons take the place of the menu
  let box = $state<HTMLElement>()
  let height = $state(0) // the menu never goes past the screen, however low that is

  const page = app.stack.at(-1)!
  const card = from.getBoundingClientRect()
  const above = card.top > innerHeight / 2 // the menu opens on the side that has room

  function close() {
    onclose()
    // Under a finger, the page stays where it is.
    tick().then(() => (!from.isConnected ? focusFirst() : platform.touch ? from.focus({ preventScroll: true }) : focus(from)))
    return true
  }
  onMount(() => {
    box?.querySelector('button')?.focus()
    return closeFirst(() => (removing ? show(false) : close()))
  })

  function show(reasons: boolean) {
    removing = reasons
    tick().then(() => document.getElementById(reasons ? 'menu-tidy' : 'menu-forget')?.focus())
    return true
  }

  // Starting may wait for the addons: the menu stays open with a spinner.
  async function run(name: string, action: () => unknown) {
    if (busy) return
    busy = name
    await action()
    page.focus = from // when coming back, the selection returns to the card and not to this menu, long gone
    close()
  }
  const time = (s: number) => `${Math.floor(s / 60)} min`
</script>

{#snippet item(id: string, Icon: typeof Play, label: string, action: () => unknown, hint = '', stays = false)}
  <button id="menu-{id}" role="menuitem" class="choice justify-start! gap-3" onclick={() => (stays ? action() : run(id, action))}>
    {#if busy === id}<span class="loading loading-spinner size-5"></span>{:else}<Icon class="size-5 shrink-0" />{/if}
    <span class="flex-1">{label}</span>{#if hint}<span class="text-xs opacity-60">{hint}</span>{/if}
  </button>
{/snippet}

<button
  tabindex="-1"
  class="fixed inset-0 z-20 bg-black/40"
  aria-label={t('Close')}
  onclick={close}
  transition:fade={{ duration: FADE.quick }}
></button>
<div
  bind:this={box}
  data-modal
  role="menu"
  aria-label={t('Options for {name}', { name: meta.name })}
  class="scroller fixed z-30 max-h-[calc(100vh-1.5rem-var(--safe-top)-var(--safe-bottom))] w-76 rounded-3xl border border-white/15 bg-base-200/20 p-2 shadow-xl backdrop-blur-md tv:bg-base-200/90 tv:backdrop-blur-none"
  bind:offsetHeight={height}
  style="left:clamp(0.75rem, {card.left}px, 100vw - 19.75rem);top:max(0.75rem + var(--safe-top), min({above
    ? card.top - 12 - height
    : card.bottom + 12}px, 100vh - 0.75rem - var(--safe-bottom) - {height}px))"
  transition:fade={{ duration: FADE.panel }}
>
  {#if removing}
    {@render item('back', ArrowLeft, t('Remove from the list'), () => show(false), '', true)}
    {@render item('tidy', Eraser, t('Just tidy up'), () => forget(meta.id))}
    {@render item('drop', ThumbsDown, t('Not for me'), () => drop(meta))}
  {:else}
    {@render item(
      'play',
      Play,
      entry.pos ? t('Resume') : t('Play'),
      () => resume(entry),
      entry.dur > entry.pos && entry.pos ? t('{time} left', { time: time(entry.dur - entry.pos) }) : '',
    )}
    {#if entry.pos}{@render item('restart', RotateCcw, t('Start over'), () => resume(entry, 0))}{/if}
    {@render item('sources', List, t('Change source'), () => push('sources', { meta, video, request: fetchStreams(meta.type, video.id) }))}
    {@render item('detail', Info, series ? t('See the episodes') : t('See the details'), () => push('detail', { preview: meta }))}
    {@render item('watched', CheckCheck, series ? t('Episode watched, go to the next one') : t('Mark as watched'), () =>
      markWatched(entry),
    )}
    {@render item('forget', Trash2, t('Remove from the list'), () => show(true), '', true)}
  {/if}
</div>
