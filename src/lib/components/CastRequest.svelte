<script lang="ts">
  // On the TV: a phone wants to play on it for the first time.
  import { onMount } from 'svelte'
  import { t } from '$lib/i18n'
  import { receiver } from '$lib/state/receiver.svelte'
  import { focusFirst } from '$lib/utils/remote'
  import Modal from './Modal.svelte'

  const heading = $derived(t('Let {name} play on this TV?', { name: receiver.asking?.name ?? '' }))
  // It opens by itself, over whatever was selected.
  const before = document.activeElement as HTMLElement | null
  onMount(() => () => setTimeout(() => (before?.isConnected && before !== document.body ? before.focus() : focusFirst())))
</script>

<Modal label={heading} onclose={() => receiver.answer(false)} class="max-w-xl gap-4 p-6">
  <h2 class="text-xl font-bold">{heading}</h2>
  <p class="text-soft">{t('It is asked once. To forget the phones, turn this off in Settings, Phone.')}</p>
  <!-- The refusal first: this may open right under a press meant for something else. -->
  <div class="flex gap-3">
    <button id="cast-refuse" data-first class="btn btn-lg" onclick={() => receiver.answer(false)}>{t('Not now')}</button>
    <button id="cast-allow" class="btn btn-lg" onclick={() => receiver.answer(true)}>{t('Allow')}</button>
  </div>
</Modal>
