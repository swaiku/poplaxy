<script lang="ts">
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import Group from './Group.svelte'
  import Heading from './Heading.svelte'
  import Languages from './Languages.svelte'
  import Select from './Select.svelte'
  import Version from './Version.svelte'

  const MODES = [
    ['never', t('Never')],
    ['foreign', t('When needed')],
    ['always', t('Always')],
  ] as const
</script>

<Group title={t('Preferences')} hint={t('Poplaxy picks the source, the audio and the subtitles from this.')}>
  <Version />
  <Select
    id="sub-mode"
    label={t('Show the subtitles')}
    hint={app.prefs.subMode === 'foreign' ? t('When the audio is not in the first of your subtitle languages.') : undefined}
    options={MODES}
    value={app.prefs.subMode}
    onchange={(v) => setPref('subMode', v)}
  />
</Group>

<Heading
  title={t('Audio languages, by priority')}
  hint={t(
    'The first one available is used, and sources that announce it go first. Without a choice, the default language of the file is used.',
  )}
/>
<Languages id="audio" value={app.prefs.audio} onchange={(v) => setPref('audio', v)} />

<Heading
  title={t('Subtitle languages, by priority')}
  hint={app.prefs.subs.length
    ? t('Each one is looked for in the file, then in the subtitle addons.')
    : t('Without a language, no subtitles are shown.')}
/>
<Languages id="sub" value={app.prefs.subs} onchange={(v) => setPref('subs', v)} />
