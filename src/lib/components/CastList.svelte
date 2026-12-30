<script lang="ts">
  // The screens a video can play on: this phone, or a TV that lets it in.
  import { onMount } from 'svelte'
  import { t } from '$lib/i18n'
  import { cast, type Tv } from '$lib/player/cast.svelte'
  import Choice from './player/Choice.svelte'

  let { ontv, onphone }: { ontv: (tv: Tv) => void; onphone: () => void } = $props()

  onMount(() => {
    cast.search(true)
    return () => cast.search(false)
  })

  const NEWS: Partial<Record<typeof cast.step, string>> = {
    connecting: t('Connecting to the TV…'),
    asking: t('Accept this phone on the TV.'),
    refused: t('The TV did not accept this phone. Wait a minute, then try again.'),
    busy: t('The TV is busy. Close what is open on it, then try again.'),
    silent: t('The TV does not answer.'),
  }
  const news = $derived(
    NEWS[cast.step] ??
      (cast.tvs.length || cast.on
        ? ''
        : t('Looking for TVs… Open Poplaxy on yours, on the same Wi-Fi, and turn on “Play from a phone” in Settings, Phone.')),
  )
</script>

<Choice label={t('This phone')} checked={!cast.on} onclick={onphone} />
{#each cast.tvs as tv (tv.name)}
  <Choice label={tv.name} checked={cast.on && cast.name === tv.name} onclick={() => ontv(tv)} />
{/each}
{#if news}<p class="px-4 py-2 text-sm text-faint" role="status">{news}</p>{/if}
