<script lang="ts">
  import { t } from '$lib/i18n'
  import { platform } from '$lib/platform'
  import { app, setPref } from '$lib/state/app.svelte'
  import Group from './Group.svelte'
  import Languages from './Languages.svelte'
  import Toggle from './Toggle.svelte'
</script>

<div>
  <h2 class="text-lg font-bold">{t('Audio languages, by priority')}</h2>
  <p class="text-sm text-white/60">
    {t(
      'The first one available is used, and sources that announce it go first. Without a choice, the default language of the file is used.',
    )}
  </p>
</div>
<Languages id="audio" value={app.prefs.audio} onchange={(v) => setPref('audio', v)} />
{#if platform.engineOptions}
  <Group title={t('Output')}>
    <Toggle
      id="surround-toggle"
      on={app.prefs.surround}
      label={t('Surround sound')}
      hint={t('When the speakers allow it. Turn it off if the voices are missing or too quiet.')}
      onclick={() => setPref('surround', !app.prefs.surround)}
    />
  </Group>
{/if}
