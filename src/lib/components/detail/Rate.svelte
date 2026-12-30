<script lang="ts">
  // What the person thinks of the title, next to what the critics do.
  import { Star } from '@lucide/svelte'
  import { tick } from 'svelte'
  import { fade } from 'svelte/transition'
  import { t } from '$lib/i18n'
  import { app } from '$lib/state/app.svelte'
  import { closeFirst } from '$lib/state/navigation'
  import { rate } from '$lib/state/playback'
  import type { Meta } from '$lib/types'
  import { FADE } from '$lib/utils/motion'

  let { meta }: { meta: Meta } = $props()

  const WORDS = [
    ...[t('Dreadful'), t('Very bad'), t('Bad'), t('Weak'), t('Average')],
    ...[t('Decent'), t('Good'), t('Very good'), t('Excellent'), t('Masterpiece')],
  ]
  const START = 7 // selected when there is no rating yet
  const rating = $derived(app.ratings.find((r) => r.id === meta.id)?.rating)
  let aimed = $state<number>() // star under the selection or the mouse, while it is open
  let chip = $state<HTMLElement>()
  let box = $state<HTMLElement>()
  let forget: (() => void) | undefined

  async function open() {
    aimed = rating ?? START
    forget = closeFirst(() => {
      close()
      return true
    })
    await tick()
    document.getElementById(`star-${aimed}`)?.focus({ preventScroll: true })
  }
  function close() {
    if (aimed === undefined) return
    aimed = undefined
    forget?.()
    chip?.focus({ preventScroll: true })
  }
  $effect(() => () => forget?.())
  /** The same star again takes the rating away. */
  function choose(value: number) {
    rate($state.snapshot(meta), value === rating ? undefined : value)
    close()
  }
  const outside = (e: PointerEvent) => ![box, chip].some((el) => el?.contains(e.target as Node)) && close()
</script>

<svelte:window onpointerdown={outside} />

<button
  bind:this={chip}
  id="rate-{meta.id}"
  class="btn -my-1 h-8 min-h-0 gap-1.5 rounded-full px-3 text-sm"
  aria-haspopup="dialog"
  aria-expanded={aimed !== undefined}
  aria-label={rating ? t('Your rating: {rating} out of 10', { rating }) : t('Rate')}
  onclick={() => (aimed === undefined ? open() : close())}
>
  <Star class="size-4 {rating ? 'fill-accent text-accent' : ''}" />{rating ?? t('Rate')}
</button>
{#if aimed !== undefined}
  <div
    bind:this={box}
    data-modal
    role="dialog"
    aria-label={t('Your rating')}
    class="absolute bottom-[calc(100%+0.75rem)] left-0 z-10 w-100 max-w-full rounded-3xl border border-white/15 bg-base-200 px-4 py-3 shadow-xl"
    transition:fade={{ duration: FADE.quick }}
  >
    <div class="flex items-center gap-2 px-1 pb-1">
      <span class="flex-1 text-base font-semibold">{WORDS[aimed - 1]}</span>
      <span class="text-sm text-faint"><span class="text-xl font-extrabold text-accent">{aimed}</span> / 10</span>
    </div>
    <div class="flex">
      {#each WORDS as word, i (i)}
        <button
          id="star-{i + 1}"
          class="grid h-11 flex-1 cursor-pointer place-items-center rounded-xl outline-2 -outline-offset-2 outline-transparent focus-visible:outline-white"
          aria-label={i + 1 === rating ? t('Remove my rating') : `${i + 1} · ${word}`}
          onfocus={() => (aimed = i + 1)}
          onpointerenter={() => (aimed = i + 1)}
          onclick={() => choose(i + 1)}><Star class="size-6 {i < aimed ? 'fill-accent text-accent' : 'text-faint'}" /></button
        >
      {/each}
    </div>
  </div>
{/if}
