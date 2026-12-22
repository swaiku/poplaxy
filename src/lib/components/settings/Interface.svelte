<script lang="ts">
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import Option from './Option.svelte'
  import Toggle from './Toggle.svelte'
</script>

<div>
  <h2 class="text-lg font-bold">{t('Menu position')}</h2>
  <p class="text-sm text-white/60">{t('At the top of the screen, or in a column on the left.')}</p>
</div>
<div class="flex flex-wrap gap-2">
  <Option id="menu-top" label={t('Top')} on={app.prefs.menu !== 'side'} onclick={() => setPref('menu', 'top')} />
  <Option id="menu-side" label={t('Side')} on={app.prefs.menu === 'side'} onclick={() => setPref('menu', 'side')} />
</div>
<Toggle
  id="sounds-toggle"
  on={app.prefs.sounds}
  label={t('Navigation sounds')}
  hint={t('Never during playback.')}
  onclick={() => setPref('sounds', !app.prefs.sounds)}
/>
