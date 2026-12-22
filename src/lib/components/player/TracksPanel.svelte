<script module lang="ts">
  import type { TrackId } from '$lib/types'
  /** Choices made during this playback, shown without waiting for the engine. */
  export type Chosen = { sub?: TrackId; audio?: TrackId }
</script>

<script lang="ts">
  // Audio tracks or subtitles: one line per language, whose versions are browsed with the arrows.
  import { ChevronLeft, ChevronRight } from '@lucide/svelte'
  import Slider from '$lib/components/Slider.svelte'
  import { locale, t } from '$lib/i18n'
  import { platform } from '$lib/platform'
  import { langCode, langName, player, send } from '$lib/player/engine.svelte'
  import { groupByLanguage, type LanguageGroup } from '$lib/player/tracks'
  import { app, setPref } from '$lib/state/app.svelte'
  import type { Subtitle } from '$lib/types'
  import Choice from './Choice.svelte'
  import Panel from './Panel.svelte'

  interface Props {
    kind: 'sub' | 'audio'
    /** Subtitles from the addons. */
    externals: Subtitle[]
    chosen: Chosen
    /** Subtitle delay in seconds. */
    delay: number
    onlanguage: (code: string) => void
  }
  let { kind, externals, chosen = $bindable(), delay = $bindable(), onlanguage }: Props = $props()

  const tracks = $derived(player.tracks.filter((x) => x.type === kind))
  const current = $derived(tracks.find((x) => x.selected))
  const groups = $derived(
    groupByLanguage(tracks, kind === 'sub' ? externals : [], {
      selected: chosen[kind] ?? (current?.external || current?.id),
      preferred: [locale, 'en'],
      codeOf: (lang) => langCode(lang) || lang,
      nameOf: langName,
    }),
  )
  const off = $derived(kind === 'sub' && (chosen.sub === 'no' || (!chosen.sub && !current)))

  function choose(group: LanguageGroup, i: number) {
    const version = group.versions.at(i % group.versions.length)!
    chosen[kind] = version.key
    onlanguage(group.code)
    if (version.subtitle) send('addsub', { url: version.subtitle.url, lang: version.lang })
    else send(kind, version.key)
  }
  function turnOff() {
    chosen.sub = 'no'
    onlanguage('no')
    send('sub', null)
  }
</script>

{#snippet looks()}
  <p class="flex justify-between"><span>{t('Size')}</span><span>{Math.round((app.prefs.subsize ?? 1) * 100)} %</span></p>
  <Slider
    id="subsize"
    value={app.prefs.subsize ?? 1}
    min={0.5}
    max={2}
    step={0.1}
    label={t('Subtitle size')}
    onchange={(v) => {
      setPref('subsize', v)
      send('subsize', v)
    }}
  />
  {#if platform.subtitleDelay}
    <p class="flex justify-between"><span>{t('Delay')}</span><span>{delay > 0 ? '+' : ''}{delay.toFixed(1)} s</span></p>
    <Slider
      id="subdelay"
      value={delay}
      min={-5}
      max={5}
      step={0.1}
      label={t('Subtitle delay')}
      onchange={(v) => {
        delay = v
        send('subdelay', v)
      }}
    />
  {/if}
{/snippet}

<Panel label={kind === 'sub' ? t('Subtitles') : t('Audio language')} footer={kind === 'sub' && !off ? looks : undefined}>
  {#if kind === 'sub'}<Choice label={t('Off')} checked={off} onclick={turnOff} />{/if}
  {#each groups as g (g.code)}
    {const on = $derived(g.index >= 0 && !off)}
    <Choice
      label={langName(g.versions[0].lang)}
      checked={on}
      more={g.versions.length > 1 ? g.versions.length : undefined}
      onclick={() => {
        if (!on) choose(g, 0)
      }}
    />
    {#if on && g.versions.length > 1}
      <div class="flex items-center gap-1 pr-1 pl-4 text-xs text-white/70">
        <span class="min-w-0 flex-1"
          ><span class="block font-semibold">{t('Version {n} of {total}', { n: g.index + 1, total: g.versions.length })}</span><span
            class="block truncate opacity-70">{g.versions[g.index].detail || t('In the file')}</span
          ></span
        >
        <button id="variant-prev" class="icon size-9" aria-label={t('Previous version')} onclick={() => choose(g, g.index - 1)}
          ><ChevronLeft /></button
        >
        <button id="variant-next" class="icon size-9" aria-label={t('Next version')} onclick={() => choose(g, g.index + 1)}
          ><ChevronRight /></button
        >
      </div>
    {/if}
  {:else}
    {#if kind === 'audio'}<p class="p-4 text-sm text-white/60">{t('Only one audio track.')}</p>{/if}
  {/each}
</Panel>
