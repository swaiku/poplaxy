<script lang="ts">
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import Group from './Group.svelte'
  import Toggle from './Toggle.svelte'
</script>

<Group title="Discord">
  <Toggle
    id="discord-toggle"
    on={!!app.prefs.discord}
    label={t('Show what I am doing on Discord')}
    hint={t(
      'Your contacts see the title, the episode and the progress, the radio and its song, or that you are looking for a movie. Never for a guest.',
    )}
    onclick={() => setPref('discord', !app.prefs.discord)}
  />
</Group>
