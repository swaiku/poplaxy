<script lang="ts">
  import { t } from '$lib/i18n'
  import { phone, platform } from '$lib/platform'
  import { app, setPref } from '$lib/state/app.svelte'
  import Group from './Group.svelte'
  import Steps from './Steps.svelte'
  import Toggle from './Toggle.svelte'

  const computer = platform.pointer && !platform.touch && !phone // a phone edits the settings of the TV
  const seconds = (s: number) => t('{seconds} s', { seconds: s })
</script>

<Group title={t('Controls')}>
  <Steps
    id="step"
    label={platform.touch ? t('Back and forward buttons') : t('Left and right arrows')}
    hint={platform.touch ? undefined : t('Held down, they move by 30 s.')}
    value={app.prefs.step}
    min={5}
    max={30}
    step={5}
    text={seconds}
    onchange={(v) => setPref('step', v)}
  />
  {#if computer}
    <Steps
      id="fine-step"
      label={t('Arrows with Shift')}
      hint={t('To find an exact moment.')}
      value={app.prefs.fineStep}
      min={1}
      max={5}
      step={1}
      text={seconds}
      onchange={(v) => setPref('fineStep', v)}
    />
  {/if}
</Group>

<Group title={t('From one episode to the next')}>
  <Toggle
    id="next-toggle"
    on={app.prefs.autoNext}
    label={t('Play the next episode automatically')}
    hint={t('Otherwise, the player closes at the end.')}
    onclick={() => setPref('autoNext', !app.prefs.autoNext)}
  />
  <Steps
    id="next-wait"
    label={t('Time to choose before the next episode')}
    hint={t('From the start of the credits, or just before the end when it is unknown.')}
    value={app.prefs.nextWait}
    min={10}
    max={30}
    step={5}
    text={seconds}
    onchange={(v) => setPref('nextWait', v)}
  />
  <Toggle
    id="skip-toggle"
    on={app.prefs.skip}
    label={t('Look for the intros and the credits online')}
    hint={t('Those marked in the file can always be skipped. For the others, TheIntroDB receives the title you are watching.')}
    onclick={() => setPref('skip', !app.prefs.skip)}
  />
</Group>

{#if computer}
  <Group title={t('On this computer')}>
    <Toggle
      id="hidden-toggle"
      on={app.prefs.pauseHidden}
      label={t('Pause when the window is hidden')}
      hint={t('Minimized, or on another workspace.')}
      onclick={() => setPref('pauseHidden', !app.prefs.pauseHidden)}
    />
    {#if platform.engineOptions}
      <Toggle
        id="hwdec-toggle"
        on={app.prefs.hwdec}
        label={t('Hardware decoding')}
        hint={t('Uses less power. Turn it off if the picture is broken.')}
        onclick={() => setPref('hwdec', !app.prefs.hwdec)}
      />
    {/if}
  </Group>
{/if}
