<script lang="ts">
  // One line of the About screen. Always reachable with the remote, or the list could not be scrolled.
  // Web pages cannot be opened on the TV: OK shows the code of the link there, to open it on a phone.
  import { QrCode } from '@lucide/svelte'
  import { tick } from 'svelte'
  import { t } from '$lib/i18n'
  import { openLink, platform } from '$lib/platform'
  import Qr from './Qr.svelte'
  let { name, detail, more, url, open = false }: { name: string; detail: string; more?: string; url: string; open?: boolean } = $props()
  const id = $props.id()
  let line: HTMLElement

  async function toggle() {
    open = !open
    await tick()
    line.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
</script>

{#snippet text()}
  <span class="min-w-0">
    <span class="block truncate font-semibold">{name}</span>
    <span class="block text-sm font-normal text-white/60">{detail}</span>
  </span>
  {#if more}<span class="shrink-0 text-sm font-normal text-white/60 tabular-nums">{more}</span>{/if}
{/snippet}

<div bind:this={line}>
  {#if platform.phoneSetup}
    <button {id} class="plain flex w-full items-center gap-4 px-3 py-2 *:first:flex-1" aria-expanded={open} onclick={toggle}
      >{@render text()}<QrCode class="size-5 shrink-0 text-white/60" /></button
    >
    {#if open}<div class="px-3 py-2"><Qr text={url} label={t('QR code to {address}', { address: url })} /></div>{/if}
  {:else}
    <a
      class="plain flex items-center justify-between gap-4 px-3 py-2"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onclick={(e) => {
        if (openLink(url)) e.preventDefault()
      }}>{@render text()}</a
    >
  {/if}
</div>
