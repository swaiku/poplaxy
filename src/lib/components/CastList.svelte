<script lang="ts">
  // The screens a video can play on: this phone, or a TV. Reaching a TV takes the place of the list until it is there.
  import { Check, Smartphone, Tv as Screen } from '@lucide/svelte'
  import { onMount } from 'svelte'
  import { t } from '$lib/i18n'
  import type { Tv } from '$lib/player/cast'
  import { cast } from '$lib/player/cast.svelte'
  import CodeField from './CodeField.svelte'

  let { ontv, onphone }: { ontv: (tv: Tv) => void; onphone: () => void } = $props()

  onMount(() => {
    cast.search(true)
    return () => cast.search(false)
  })

  type Texts = Partial<Record<typeof cast.step, string>>
  const WAITING: Texts = {
    connecting: t('Connecting to the TV…'),
    opening: t('Opening Poplaxy on the TV…'),
    asking: t('Accept this phone on the TV.'),
    code: t('Enter the code shown on the TV. It is only asked once.'),
    wrong: t('This is not the code shown on the TV. Try again.'),
  }
  const FAILED: Texts = {
    refused: t('The TV did not accept this phone. Wait a minute, then try again.'),
    busy: t('The TV is busy. Close what is open on it, then try again.'),
    silent: t('The TV does not answer.'),
    missing: t(
      'Poplaxy does not answer on this TV. Check that it is installed there, and that “Play from a phone” is on in Settings, Phone.',
    ),
  }
  const waiting = $derived(WAITING[cast.step])
</script>

{#snippet screen(id: string, Icon: typeof Screen, name: string, checked: boolean, onclick: () => void, hint = '')}
  <button role="menuitemradio" {id} aria-checked={checked} class="choice gap-4! px-3!" {onclick}>
    <Icon class="size-6 shrink-0 opacity-70" />
    <span class="min-w-0 flex-1">
      <span class="block truncate text-base font-semibold">{name}</span>
      {#if hint}<span class="block text-xs font-normal opacity-60">{hint}</span>{/if}
    </span>
    {#if checked}<Check class="size-5 shrink-0" />{/if}
  </button>
{/snippet}

{#if waiting}
  <div class="flex flex-col items-center gap-4 px-3 pt-2 pb-3 text-center">
    <div>
      <p class="text-xl font-bold">{cast.name}</p>
      <p class="mt-1 text-sm text-balance {cast.step === 'wrong' ? 'text-error' : 'text-soft'}" role="status">{waiting}</p>
    </div>
    {#if cast.typing}
      {#key cast.step}<CodeField label={t('Code shown on the TV')} wrong={cast.step === 'wrong'} oncode={cast.confirm} />{/key}
    {:else}<span class="loading loading-spinner size-8"></span>{/if}
    <button id="cast-cancel" class="btn w-full" onclick={() => cast.end()}>{t('Cancel')}</button>
  </div>
{:else}
  {@render screen('cast-phone', Smartphone, t('This phone'), !cast.on, onphone)}
  {#each cast.tvs as tv (tv.name)}
    {@render screen(
      `cast-${tv.name}`,
      Screen,
      tv.name,
      cast.on && cast.name === tv.name,
      () => ontv(tv),
      tv.address ? '' : t('Poplaxy opens by itself'),
    )}
  {/each}
  {#if FAILED[cast.step]}
    <p class="mx-1 mt-2 mb-1 rounded-2xl bg-white/8 px-4 py-3 text-sm text-pretty" role="alert">{FAILED[cast.step]}</p>
  {:else if !cast.tvs.length && !cast.on}
    <p class="flex items-center gap-4 px-3 py-3 text-sm text-pretty text-faint" role="status">
      <span class="loading loading-spinner size-6 shrink-0"></span>{t(
        'Looking for TVs on the same Wi-Fi… If yours does not show up, open Poplaxy on it, and turn on “Play from a phone” in Settings, Phone.',
      )}
    </p>
  {/if}
{/if}
