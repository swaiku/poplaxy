<script lang="ts">
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import Select from './Select.svelte'
</script>

<Select
  id="lang"
  label={t('Language')}
  hint={t('The app restarts to change it.')}
  options={[
    ['system', t('Same as the system')],
    ['fr', 'Français'],
    ['en', 'English'],
  ]}
  value={app.prefs.lang ?? 'system'}
  onchange={(v) => setPref('lang', v === 'system' ? undefined : v)}
/>
