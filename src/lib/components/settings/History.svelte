<script lang="ts">
  import { t } from '$lib/i18n'
  import { phone } from '$lib/platform'
  import { app } from '$lib/state/app.svelte'
  import { clearHistory } from '$lib/state/profiles.svelte'
  import { simkl } from '$lib/state/simkl.svelte'
  import type { HISTORY } from '$lib/utils/profiles'
  import Group from './Group.svelte'

  type Kind = (typeof HISTORY)[number]
  const LINES: { id: Kind; label: string; hint: string }[] = [
    { id: 'progress', label: t('Continue watching'), hint: t('Where you stopped in each title, and the series you follow.') },
    { id: 'seen', label: t('Watched'), hint: t('The check marks on the movies and the episodes.') },
    { id: 'searches', label: t('Searches'), hint: t('The last ones, on the Explore page.') },
  ]
  let clearing = $state<Kind>() // pressed once: the second press clears it
  let cleared = $state<Kind[]>([]) // the phone does not know what the TV holds
  const isEmpty = (id: Kind) => (phone ? cleared.includes(id) : !app[id].length)

  function clear(id: Kind) {
    if (clearing !== id) return (clearing = id)
    clearing = undefined
    clearHistory(id)
    cleared.push(id)
  }
</script>

<Group>
  {#each LINES as { id, label, hint } (id)}
    <div>
      <!-- The button stays once it is empty, or the focus would be lost. -->
      <button
        id="history-{id}"
        class="plain flex w-full items-center justify-between gap-4 px-3 py-2"
        aria-disabled={isEmpty(id)}
        onblur={() => (clearing = undefined)}
        onclick={() => isEmpty(id) || clear(id)}
      >
        <span>
          <span class="block font-semibold">{label}</span>
          <span class="block text-sm font-normal opacity-60">{hint}</span>
        </span>
        <span
          class="shrink-0 rounded-field px-4 py-2 text-sm font-semibold {isEmpty(id)
            ? 'text-faint'
            : clearing === id
              ? 'bg-error text-error-content'
              : 'bg-white/10'}"
          >{isEmpty(id)
            ? t('Empty')
            : clearing === id
              ? simkl.connected && id !== 'searches'
                ? t('Clear everywhere?')
                : t('Clear for good?')
              : t('Clear')}</span
        >
      </button>
    </div>
  {/each}
</Group>
<!-- The sync cannot tell this from titles unmarked one by one. A phone does not know whether the TV has an account. -->
{#if simkl.connected || phone}
  <p class="text-sm font-semibold">
    {t('With a Simkl account, what you clear here also leaves it, and your other devices. To keep it there, disconnect Simkl first.')}
  </p>
{/if}
<p class="text-sm text-faint">{t('Your lists, your ratings and your favorites are not touched.')}</p>
