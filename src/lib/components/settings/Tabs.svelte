<script lang="ts">
  // The tabs of the menu that can be removed.
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import Group from './Group.svelte'
  import Toggle from './Toggle.svelte'

  const TABS = [
    { id: 'movie', label: t('Movies') },
    { id: 'series', label: t('Series') },
    { id: 'anime', label: t('Anime') },
  ] as const
  const hidden = $derived(app.prefs.hiddenTabs ?? [])
</script>

<Group title={t('Menu')} hint={t('Home, Explore and Settings are always there.')}>
  {#each TABS as { id, label } (id)}
    <Toggle
      id="tab-{id}"
      on={!hidden.includes(id)}
      {label}
      onclick={() => setPref('hiddenTabs', hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id])}
    />
  {/each}
</Group>
