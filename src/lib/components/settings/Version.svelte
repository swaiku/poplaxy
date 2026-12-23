<script lang="ts">
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import Select from './Select.svelte'

  let { hint }: { hint?: string } = $props()
  const VERSIONS = [
    ['dub', t('Dubbed')],
    ['sub', t('Original with subtitles')],
    ['any', t('Either')],
  ] as const
</script>

<Select
  id="version"
  label={t('Preferred version')}
  {hint}
  options={VERSIONS}
  value={app.prefs.version}
  onchange={(v) => setPref('version', v)}
/>
