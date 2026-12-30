<script lang="ts">
  // The account of the profile in use. It is approved on simkl.com: nothing has to be typed here.
  import { Check, Copy, ExternalLink } from '@lucide/svelte'
  import { onDestroy, tick } from 'svelte'
  import { t } from '$lib/i18n'
  import { followLink, platform } from '$lib/platform'
  import { app } from '$lib/state/app.svelte'
  import { cancel, connect, disconnect, simkl } from '$lib/state/simkl.svelte'
  import { GUEST } from '$lib/utils/profiles'
  import { focus } from '$lib/utils/remote'
  import { timer } from '$lib/utils/timer'
  import Qr from './Qr.svelte'

  const COPIED_SHOWN = 2000 // ms
  let typed = $state<HTMLElement>()
  let copied = $state(false)
  const hiding = timer()

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Not allowed in every web view. Refused here too, the code at least stays selected.
      getSelection()?.selectAllChildren(typed!)
      if (!document.execCommand('copy')) return
    }
    copied = true
    hiding.start(() => (copied = false), COPIED_SHOWN)
  }

  onDestroy(cancel)

  // The button that was pressed goes away: the focus must not be lost with it.
  $effect(() => {
    const id = simkl.connected ? 'simkl-remove' : simkl.code ? 'simkl-cancel' : ''
    if (id && document.activeElement === document.body) tick().then(() => focus(document.getElementById(id)))
  })
</script>

<section class="flex flex-col gap-4 rounded-box border border-white/10 bg-base-200 p-5">
  <h2 class="text-lg font-bold">Simkl</h2>
  <p class="text-sm text-faint">
    {t(
      'Finds what you were watching, what you have seen, your list and your ratings on your other devices. Simkl then receives everything this profile watches. The settings and the addons stay on this device.',
    )}
  </p>
  {#if app.profile === GUEST}
    <p class="text-sm">{t('Not for a guest: switch to a profile first.')}</p>
  {:else if simkl.connected}
    <div class="flex items-center justify-between gap-4">
      <p class="font-semibold" role="status">
        {simkl.busy ? t('Syncing…') : simkl.failed ? t('Simkl does not answer. Poplaxy will try again.') : t('Connected')}
      </p>
      <button id="simkl-remove" class="btn btn-lg" onclick={disconnect}>{t('Disconnect')}</button>
    </div>
  {:else if simkl.code}
    {const { text, page, link } = $derived(simkl.code)}
    <p class="text-sm">
      {platform.touch
        ? t('Approve this code on {page}, then come back:', { page })
        : t('Scan this code with a phone, or open {page} and type:', { page })}
    </p>
    <div class="flex flex-wrap items-center gap-4">
      <p bind:this={typed} class="text-2xl font-bold tracking-widest whitespace-nowrap select-text" role="status">{text}</p>
      {#if platform.pointer}
        <button id="simkl-copy" class="btn btn-lg" onclick={() => copy(text)}
          >{#if copied}<Check class="size-5" />{t('Copied')}{:else}<Copy class="size-5" />{t('Copy')}{/if}</button
        >
      {/if}
    </div>
    {#if !platform.touch}<Qr text={link} label={t('QR code to {address}', { address: page })} />{/if}
    <div class="flex gap-3">
      {#if platform.pointer}
        <a id="simkl-open" class="btn btn-lg" href={link} target="_blank" rel="noopener noreferrer" onclick={followLink}
          >{t('Open here')}<ExternalLink class="size-5" /></a
        >
      {/if}
      <button id="simkl-cancel" class="btn btn-lg" onclick={cancel}>{t('Cancel')}</button>
    </div>
  {:else}
    <button id="simkl-connect" class="btn btn-lg self-start phone:self-stretch" disabled={simkl.busy} onclick={connect}
      >{t('Connect an account')}</button
    >
  {/if}
  <p class="text-xs text-faint">{t('Powered by Simkl (simkl.com).')}</p>
</section>
