<script lang="ts">
  import dark from '../../../assets/preview-dark.jpg'
  import light from '../../../assets/preview-light.jpg'
  import { t } from '$lib/i18n'
  import { DEFAULT_STYLE, matches, NORMAL_SIZE, PRESETS, toCss } from '$lib/player/subtitles'
  import { app, setPref } from '$lib/state/app.svelte'
  import type { SubtitleStyle } from '$lib/types'
  import Group from './Group.svelte'
  import Languages from './Languages.svelte'
  import Select from './Select.svelte'
  import Steps from './Steps.svelte'
  import Swatches from './Swatches.svelte'
  import Toggle from './Toggle.svelte'

  const MODES = [
    ['never', t('Never')],
    ['foreign', t('When the audio is not in my language')],
    ['always', t('Always')],
  ] as const
  const LOOKS = [
    ['classic', t('Classic')],
    ['cinema', t('Cinema')],
    ['boxed', t('Boxed')],
    ['soft', t('Soft')],
  ] as const
  const EDGES = [
    ['outline', t('Outline')],
    ['shadow', t('Shadow')],
    ['none', t('No edge')],
  ] as const

  const style = $derived(app.prefs.subStyle)
  const change = (patch: Partial<SubtitleStyle>) => setPref('subStyle', { ...style, ...patch })
  const percent = (v: number) => `${v} %`

  const SCREEN = 9 / 16 // the preview is as wide as the screen it stands for
</script>

<Group title={t('Display')}>
  <Select
    id="sub-mode"
    label={t('Show the subtitles')}
    hint={app.prefs.subMode === 'foreign'
      ? t('My language is the first of the list below. A movie dubbed in it starts without subtitles.')
      : undefined}
    options={MODES}
    value={app.prefs.subMode}
    onchange={(v) => setPref('subMode', v)}
  />
</Group>

<div>
  <h2 class="text-lg font-bold">{t('Subtitle languages, by priority')}</h2>
  <p class="text-sm text-white/60">
    {app.prefs.subs.length
      ? t('Each one is looked for in the file, then in the subtitle addons.')
      : t('Without a language, no subtitles are shown.')}
  </p>
</div>
<Languages id="sub" value={app.prefs.subs} onchange={(v) => setPref('subs', v)} />

<div class="appearance flex flex-col gap-6">
  <div class="relative z-30">
    <h2 class="text-lg font-bold">{t('Appearance')}</h2>
    <p class="text-sm text-white/60">{t('Subtitles stored as pictures, as on Blu-ray, keep their own look.')}</p>
  </div>
  <!-- Stays in view while the settings below scroll; its shadow hides them once they are above it. -->
  <div
    class="preview @container sticky top-0 z-20 aspect-8/3 shrink-0 overflow-hidden rounded-box bg-black shadow-[0_-5rem_0_var(--color-base-100)] narrow:top-20 phone:top-36"
  >
    <img src={light} alt="" class="absolute inset-0 size-full object-cover" />
    <img src={dark} alt="" class="dark absolute inset-0 size-full object-cover" />
    <p
      class="absolute inset-x-0 text-center leading-tight"
      style="bottom:{style.position * SCREEN}cqw; font-size:{NORMAL_SIZE * SCREEN * style.size}cqw"
    >
      <span class="box-decoration-clone px-[0.2em]" style={toCss(style)}>{t('Good evening! The movie is about to start.')}</span>
    </p>
  </div>

  <Group title={t('Style')}>
    <Select
      id="sub-look"
      label={t('Look')}
      options={LOOKS}
      value={LOOKS.find(([look]) => matches(style, PRESETS[look]))?.[0]}
      other={t('Custom')}
      onchange={(look) => change(PRESETS[look])}
    />
    <Steps
      id="sub-size"
      label={t('Size')}
      value={style.size}
      min={0.5}
      max={2}
      step={0.1}
      text={(v) => `${Math.round(v * 100)} %`}
      onchange={(size) => change({ size })}
    />
    <Steps
      id="sub-position"
      label={t('Distance from the bottom')}
      value={style.position}
      min={0}
      max={30}
      step={1}
      text={percent}
      onchange={(position) => change({ position })}
    />
    <Toggle
      id="sub-bold"
      on={style.bold}
      label={t('Bold')}
      hint={t('Thicker letters, easier to read from afar.')}
      onclick={() => change({ bold: !style.bold })}
    />
    <Toggle
      id="sub-original"
      on={style.original}
      label={t('Keep the original style')}
      hint={t('For subtitles that come with their own fonts and colors (ASS), common in anime.')}
      onclick={() => change({ original: !style.original })}
    />
  </Group>

  <Group title={t('Colors')}>
    <Swatches id="sub-color" label={t('Text color')} value={style.color} onchange={(color) => change({ color })} />
    <Select id="sub-edge" label={t('Edge')} options={EDGES} value={style.edge} onchange={(edge) => change({ edge })} />
    {#if style.edge !== 'none'}
      <Swatches id="sub-edge-color" label={t('Edge color')} value={style.edgeColor} onchange={(edgeColor) => change({ edgeColor })} />
    {/if}
    <Steps
      id="sub-opacity"
      label={t('Background opacity')}
      value={style.opacity}
      min={0}
      max={100}
      step={5}
      text={percent}
      onchange={(opacity) => change({ opacity })}
    />
    {#if style.opacity}
      <Swatches
        id="sub-background"
        label={t('Background color')}
        value={style.background}
        onchange={(background) => change({ background })}
      />
    {/if}
  </Group>
  <button id="sub-reset" class="btn self-start" onclick={() => setPref('subStyle', DEFAULT_STYLE)}>{t('Reset')}</button>
</div>

<style>
  /* The remote brings the selection to the middle of the screen: lower here, clear of the preview. */
  .appearance :global(:is(button, [role='slider'])) {
    scroll-margin-top: 22rem;
  }
  /* From the bright scene to the dark one: subtitles must be readable on both. */
  .dark {
    animation: scene 10s ease-in-out infinite alternate;
  }
  @keyframes scene {
    0%,
    40% {
      opacity: 0;
    }
    60%,
    100% {
      opacity: 1;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .dark {
      animation: none;
      clip-path: inset(0 0 0 50%);
    }
  }
</style>
