<script lang="ts">
  // A service that needs an API key of the user.
  import { ExternalLink } from '@lucide/svelte'
  import type { Snippet } from 'svelte'
  import { t } from '$lib/i18n'
  import { openLink, platform } from '$lib/platform'
  import { app, setPref, toast } from '$lib/state/app.svelte'
  import { keyboardOnDemand } from '$lib/utils/remote'

  interface Props {
    pref: 'tmdb' | 'mdblist'
    name: string
    title: string
    hint: string
    /** Page where the key is. */
    href: string
    logo?: string
    /** The key in what was typed, if there is one. */
    read?: (given: string) => string | undefined
    /** Fails when the service refuses the key. */
    check: (key: string) => Promise<unknown>
    onremove?: () => void
    children: Snippet
  }
  let { pref, name, title, hint, href, logo, read = (given) => given, check, onremove, children }: Props = $props()

  let key = $state('')
  let busy = $state(false)

  async function submit(e: SubmitEvent) {
    e.preventDefault()
    const given = read(key.trim())
    if (!given) return toast(t('This is not an API key: it has 32 characters, digits and letters from a to f.'))
    busy = true
    try {
      await check(given)
      setPref(pref, given)
      key = ''
    } catch (err) {
      const refused = err instanceof Error && ['HTTP 401', 'HTTP 403'].includes(err.message)
      toast(refused ? t('{name} refuses this key.', { name }) : t('{name} cannot be reached. Check the connection.', { name }))
    }
    busy = false
  }
  function remove() {
    setPref(pref, '')
    onremove?.()
  }
</script>

<section class="flex flex-col gap-4 rounded-box border border-white/10 bg-base-200 p-5">
  <div class="flex items-center justify-between gap-4">
    <h2 class="text-lg font-bold">{title}</h2>
    {#if logo}<img src={logo} alt={name} class="h-3.5" />{/if}
  </div>
  <p class="text-sm text-white/60">{hint}</p>
  {#if app.prefs[pref]}
    <div class="flex items-center justify-between gap-4">
      <p class="font-semibold" role="status">{t('Connected')}</p>
      <button id="{pref}-remove" class="btn phone:btn-lg" onclick={remove}>{t('Remove the key')}</button>
    </div>
  {:else}
    {#if platform.phoneSetup}
      <p class="text-sm">{t('Easier from your phone: Settings, Phone.')}</p>
    {:else}
      <a
        id="{pref}-get"
        class="btn self-start phone:btn-lg phone:self-stretch"
        {href}
        target="_blank"
        rel="noopener noreferrer"
        onclick={(e) => {
          if (openLink(e.currentTarget.href)) e.preventDefault()
        }}>{t('Get a free key')}<ExternalLink class="size-4" /></a
      >
    {/if}
    <form class="flex gap-3 phone:flex-col" onsubmit={submit}>
      <input
        id="{pref}-key"
        {@attach keyboardOnDemand}
        class="input input-lg w-full flex-1 phone:flex-none"
        type="text"
        autocapitalize="off"
        autocomplete="off"
        spellcheck="false"
        placeholder={t('API key')}
        aria-label={t('{name} API key', { name })}
        bind:value={key}
      />
      <button id="{pref}-save" class="btn btn-lg" disabled={busy || !key.trim()}>{t('Save')}</button>
    </form>
  {/if}
  <p class="text-xs text-white/50">{@render children()}</p>
</section>
