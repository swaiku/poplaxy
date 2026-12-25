<script lang="ts">
  import { ChevronDown, ExternalLink } from '@lucide/svelte'
  import { onMount } from 'svelte'
  import { t } from '$lib/i18n'
  import { openLink, platform } from '$lib/platform'
  import { addAddon, removeAddon, updateAddon } from '$lib/state/addons.svelte'
  import { app, toast } from '$lib/state/app.svelte'
  import { closeFirst } from '$lib/state/navigation'
  import type { Addon } from '$lib/types'
  import { brings } from '$lib/utils/protocol'
  import { keyboardOnDemand } from '$lib/utils/remote'
  import Knob from './Knob.svelte'

  let url = $state('')
  let busy = $state(false)
  let message = $state('')
  let opened = $state<string | null>(null) // address of the unfolded addon
  let changed = $state('') // its new address

  async function submit(e: SubmitEvent, old?: Addon) {
    e.preventDefault()
    busy = true
    message = ''
    try {
      const name = await addAddon(old ? changed : url, old)
      message = old ? t('Settings of {name} saved.', { name }) : t('{name} is installed.', { name })
      if (old) opened = null
      else url = ''
    } catch (err) {
      toast(err instanceof Error ? t(err.message) : String(err))
    }
    busy = false
  }

  // Going back first folds the addon.
  onMount(() =>
    closeFirst(() => {
      const open = !!opened
      opened = null
      return open
    }),
  )
</script>

<ul class="rows shrink-0 overflow-hidden rounded-box border border-white/10 bg-base-200">
  {#each app.addons as a, i (a.base)}
    {const name = $derived(a.manifest?.name ?? a.base)}
    {const open = $derived(opened === a.base)}
    <li class="border-b border-white/10 p-2 last:border-0">
      <div class="flex items-center gap-2">
        <button
          id="addon-{i}"
          class="plain flex min-w-0 flex-1 items-center justify-between gap-3 px-3 py-2"
          aria-expanded={open}
          onclick={() => {
            opened = open ? null : a.base
            changed = ''
          }}
        >
          <span class="min-w-0 {a.off ? 'opacity-50' : ''}">
            <span class="block truncate font-semibold">{name}</span>
            <span class="block truncate text-sm font-normal opacity-60"
              >{[a.off && t('Disabled'), ...(a.manifest ? brings(a.manifest) : [!a.off && t('Unreachable for now')])]
                .filter(Boolean)
                .join(' · ')}</span
            >
          </span>
          <ChevronDown class="size-5 shrink-0 opacity-60 {open ? 'rotate-180' : ''}" />
        </button>
        <button
          id="addon-on-{i}"
          role="switch"
          aria-checked={!a.off}
          aria-label={t('Enable {name}', { name })}
          class="plain flex h-12 items-center rounded-xl px-3 focus:bg-white/20"
          onclick={() => updateAddon(a.base, { off: !a.off })}><Knob on={!a.off} /></button
        >
      </div>
      {#if open}
        <div class="flex flex-col gap-3 px-3 pt-2 pb-3">
          {#if a.manifest?.description}<p class="line-clamp-4 text-sm text-white/60">{a.manifest.description}</p>{/if}
          {#if a.manifest?.behaviorHints?.configurable}
            {#if platform.phoneSetup}
              <p class="text-sm">{t('To change its settings, use your phone: Settings, Phone.')}</p>
            {:else}
              <a
                id="addon-configure"
                class="btn phone:btn-lg"
                href="{a.base}/configure"
                target="_blank"
                rel="noopener noreferrer"
                onclick={(e) => {
                  if (openLink(e.currentTarget.href)) e.preventDefault()
                }}>{t('Open its settings')}<ExternalLink class="size-4" /></a
              >
              <form class="flex flex-col gap-3" onsubmit={(e) => submit(e, a)}>
                <label class="text-sm text-white/60" for="addon-changed"
                  >{t('Once you are done, copy the installation address the page gives you and paste it here.')}</label
                >
                <div class="flex gap-3 phone:flex-col">
                  <input
                    id="addon-changed"
                    class="input input-lg w-full flex-1 phone:flex-none"
                    type="text"
                    inputmode="url"
                    autocapitalize="off"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder={t('New address')}
                    bind:value={changed}
                  />
                  <button id="addon-save" class="btn btn-lg" disabled={busy || !changed.trim()}>{t('Save')}</button>
                </div>
              </form>
            {/if}
          {/if}
          <button id="addon-remove" class="btn phone:btn-lg" onclick={() => removeAddon(a.base)}>{t('Remove {name}', { name })}</button>
        </div>
      {/if}
    </li>
  {/each}
</ul>
<form class="flex shrink-0 gap-3 phone:flex-col" onsubmit={submit}>
  <input
    id="addon-url"
    {@attach keyboardOnDemand}
    class="input input-lg w-full flex-1 phone:flex-none"
    type="text"
    inputmode="url"
    autocapitalize="off"
    autocomplete="off"
    spellcheck="false"
    placeholder="https://…/manifest.json"
    aria-label={t('Address of the addon')}
    bind:value={url}
  />
  <button id="addon-add" class="btn btn-lg" disabled={busy || !url.trim()}>{t('Install')}</button>
</form>
<p class="text-sm text-white/60" role="status">
  {message ||
    t(
      'Paste the address of a Stremio addon. It sees the titles you open: only install the ones you trust, for videos you have the right to watch.',
    )}
</p>
