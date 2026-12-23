<script lang="ts">
  // One line of the About screen. Always reachable with the remote, or the list could not be scrolled.
  import { openLink, platform } from '$lib/platform'
  let { name, detail, more, url }: { name: string; detail: string; more?: string; url: string } = $props()
</script>

{#snippet text()}
  <span class="min-w-0">
    <span class="block truncate font-semibold">{name}</span>
    <span class="block text-sm font-normal text-white/60">{detail}</span>
  </span>
  {#if more}<span class="shrink-0 text-sm font-normal text-white/60 tabular-nums">{more}</span>{/if}
{/snippet}

<div>
  {#if platform.phoneSetup}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div tabindex="0" class="plain flex items-center justify-between gap-4 px-3 py-2">{@render text()}</div>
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
