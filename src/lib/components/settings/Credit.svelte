<script lang="ts">
  // One line of the About screen. Always reachable with the remote, or the list could not be scrolled.
  // Web pages cannot be opened on the TV: OK shows the code of the link in large there, to open it on a phone.
  import { QrCode } from '@lucide/svelte'
  import { followLink, platform } from '$lib/platform'
  import { showQr } from './QrDialog.svelte'
  let { name, detail, more, url }: { name: string; detail: string; more?: string; url: string } = $props()
  const id = $props.id()
</script>

{#snippet text()}
  <span class="min-w-0">
    <span class="block truncate font-semibold">{name}</span>
    <span class="block text-sm font-normal text-faint">{detail}</span>
  </span>
  {#if more}<span class="shrink-0 text-sm font-normal text-faint tabular-nums">{more}</span>{/if}
{/snippet}

<div>
  {#if platform.phoneSetup}
    <button {id} class="plain flex w-full items-center gap-4 px-3 py-2 *:first:flex-1" onclick={() => showQr(name, url)}
      >{@render text()}<span class="flex shrink-0 items-center gap-2 rounded-field bg-white/10 px-3 py-2 text-sm font-semibold"
        ><QrCode class="size-4" />QR</span
      ></button
    >
  {:else}
    <a
      class="plain flex items-center justify-between gap-4 px-3 py-2"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onclick={followLink}>{@render text()}</a
    >
  {/if}
</div>
