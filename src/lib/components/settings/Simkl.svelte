<script lang="ts">
  // The account of the profile in use. It is approved on simkl.com: nothing has to be typed here.
  import { Check, Copy, ExternalLink, RefreshCw } from '@lucide/svelte'
  import { onDestroy, tick } from 'svelte'
  import logo from '../../../assets/simkl.svg'
  import { t } from '$lib/i18n'
  import { followLink, platform } from '$lib/platform'
  import { app } from '$lib/state/app.svelte'
  import { cancel, connect, disconnect, simkl, syncNow } from '$lib/state/simkl.svelte'
  import { GUEST } from '$lib/utils/profiles'
  import { focus } from '$lib/utils/remote'
  import { timer } from '$lib/utils/timer'
  import { hideQr, showQr } from './QrDialog.svelte'
  import Service from './Service.svelte'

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

  const hint = $derived(simkl.code && t('Or type this code on {page}', { page: simkl.code.page.replace('https://', '') }))

  // The button that was pressed goes away, then what took its place: the focus must not be lost with them.
  let waiting = false
  $effect(() => {
    const { code } = simkl
    if (!code && !waiting) return
    waiting = !!code
    // From a couch, the page is opened on a phone.
    if (code && platform.couch) return showQr(t('Scan with your phone'), code.link, { text: code.text, hint: hint!, oncancel: cancel })
    hideQr()
    tick().then(() => focus(document.getElementById(code ? 'simkl-open' : simkl.connected ? 'simkl-sync' : 'simkl-connect')))
  })
</script>

{#snippet state()}
  {#if simkl.connected}<p class="text-right text-sm font-semibold" role="status">
      {simkl.busy ? t('Syncing…') : simkl.failed ? t('Simkl does not answer. Poplaxy will try again.') : t('Connected')}
    </p>
  {:else if simkl.code && !platform.couch}
    <button id="simkl-cancel" class="btn -my-1 -mr-3 btn-ghost" onclick={cancel}>{t('Cancel')}</button>
  {/if}
{/snippet}

<Service
  title="Simkl"
  logo={{ src: logo, alt: '', class: 'size-6' }}
  hint={t(
    'Finds what you were watching, what you have seen, your list and your ratings on your other devices. Simkl then receives everything this profile watches. The settings and the addons stay on this device.',
  )}
  {state}
>
  {#if app.profile === GUEST}
    <p class="text-sm">{t('Not for a guest: switch to a profile first.')}</p>
  {:else if simkl.connected}
    <div class="flex flex-wrap gap-3">
      <!-- Never disabled: it would lose the focus of the remote. -->
      <button id="simkl-sync" class="btn btn-lg" aria-disabled={simkl.busy} onclick={() => simkl.busy || syncNow()}
        ><RefreshCw class="size-5" />{t('Sync now')}</button
      >
      <button id="simkl-remove" class="btn btn-lg" onclick={disconnect}>{t('Disconnect')}</button>
    </div>
  {:else if simkl.code && !platform.couch}
    <a
      id="simkl-open"
      class="btn btn-lg btn-primary self-start docked:self-stretch"
      href={simkl.code.link}
      target="_blank"
      rel="noopener noreferrer"
      onclick={followLink}>{t('Open Simkl')}<ExternalLink class="size-5" /></a
    >
    <!-- For another device: the link already holds the code. -->
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-white/10 pt-3">
      <p class="text-sm text-soft">{hint}</p>
      <div class="flex items-center gap-3">
        <p bind:this={typed} class="text-2xl font-bold tracking-widest whitespace-nowrap select-text" role="status">{simkl.code.text}</p>
        <button
          id="simkl-copy"
          class="btn btn-square"
          aria-label={copied ? t('Copied') : t('Copy')}
          title={t('Copy')}
          onclick={() => simkl.code && copy(simkl.code.text)}
          >{#if copied}<Check class="size-5" />{:else}<Copy class="size-5" />{/if}</button
        >
      </div>
    </div>
  {:else}
    <button id="simkl-connect" class="btn btn-lg self-start" disabled={simkl.busy} onclick={connect}>{t('Connect an account')}</button>
  {/if}
</Service>
