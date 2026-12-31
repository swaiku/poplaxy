<script lang="ts">
  import { t } from '$lib/i18n'
  import { phone, platform } from '$lib/platform'
  import { app, setPref } from '$lib/state/app.svelte'
  import Group from './Group.svelte'
  import Language from './Language.svelte'
  import Select from './Select.svelte'
  import Steps from './Steps.svelte'
  import Colors from './Colors.svelte'
  import Toggle from './Toggle.svelte'

  // Applied on release, otherwise the slider would move away from the pointer.
  let zoom = $derived(Math.round(app.prefs.zoom * 100))
</script>

<Group title={t('Appearance')}>
  <Colors />
  <Toggle
    id="tint-toggle"
    on={!app.prefs.plain}
    label={t('Color of the picture on the page of a title')}
    hint={t('The app then goes back to its own color.')}
    onclick={() => setPref('plain', !app.prefs.plain)}
  />
  {#if !platform.touch}
    <Select
      id="menu"
      label={t('Menu position')}
      options={[
        ['top', t('Top')],
        ['side', t('Side')],
      ]}
      value={app.prefs.menu ?? 'top'}
      onchange={(v) => setPref('menu', v)}
    />
  {/if}
  {#if !phone && !platform.slow}
    <Select
      id="solid"
      label={t('Background of the menus')}
      options={[
        ['frosted', t('Frosted glass')],
        ['solid', t('Opaque')],
      ]}
      value={app.prefs.solid ? 'solid' : 'frosted'}
      onchange={(v) => setPref('solid', v === 'solid')}
    />
  {/if}
  <Steps
    id="zoom"
    label={t('Interface size')}
    value={zoom}
    min={80}
    max={140}
    step={10}
    text={(v) => `${v} %`}
    onchange={(v) => (zoom = v)}
    onrelease={() => setPref('zoom', zoom / 100)}
  />
</Group>
<Group title={t('Language and sounds')}>
  <Language />
  <Toggle
    id="sounds-toggle"
    on={app.prefs.sounds}
    label={t('Navigation sounds')}
    hint={t('Never during playback.')}
    onclick={() => setPref('sounds', !app.prefs.sounds)}
  />
</Group>
