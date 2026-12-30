<script lang="ts">
  // A service that needs an API key of the user.
  import { ExternalLink } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { followLink, platform } from '$lib/platform'
  import { app, setPref, toast } from '$lib/state/app.svelte'
  import { keyboardOnDemand } from '$lib/utils/remote'
  import Service from './Service.svelte'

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
    credit: string
  }
  let { pref, name, title, hint, href, logo, read = (given) => given, check, onremove, credit }: Props = $props()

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

{#snippet state()}{#if app.prefs[pref]}<p class="text-sm font-semibold" role="status">{t('Connected')}</p>{/if}{/snippet}

<Service {title} logo={logo ? { src: logo, alt: name } : undefined} {hint} {state} {credit}>
  {#if app.prefs[pref]}
    <button id="{pref}-remove" class="btn btn-lg self-start" onclick={remove}>{t('Remove the key')}</button>
  {:else}
    {#if platform.phoneSetup}<p class="text-sm">{t('Easier from your phone: Settings, Phone.')}</p>{/if}
    <form class="flex gap-3 docked:flex-wrap phone:flex-col" onsubmit={submit}>
      {#if !platform.phoneSetup}
        <a id="{pref}-get" class="btn btn-lg docked:w-full" {href} target="_blank" rel="noopener noreferrer" onclick={followLink}
          >{t('Get a free key')}<ExternalLink class="size-5" /></a
        >
      {/if}
      <input
        id="{pref}-key"
        {@attach keyboardOnDemand}
        class="input input-lg w-full min-w-0 flex-1 phone:flex-none"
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
</Service>
