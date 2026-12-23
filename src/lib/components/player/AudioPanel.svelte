<script lang="ts">
  // Audio tracks: one line per language, whose versions are browsed with the arrows.
  import { ChevronLeft, ChevronRight } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { langCode, langName, player, send } from '$lib/player/engine.svelte'
  import { groupByLanguage, type LanguageGroup } from '$lib/player/tracks'
  import { app } from '$lib/state/app.svelte'
  import type { TrackId } from '$lib/types'
  import Choice from './Choice.svelte'
  import Panel from './Panel.svelte'

  /** `chosen`: choice made during this playback, shown without waiting for the engine. */
  let { chosen = $bindable(), onlanguage }: { chosen?: TrackId; onlanguage: (code: string) => void } = $props()

  const tracks = $derived(player.tracks.filter((x) => x.type === 'audio'))
  const groups = $derived(
    groupByLanguage(tracks, [], {
      selected: chosen ?? tracks.find((x) => x.selected)?.id,
      preferred: app.prefs.audio,
      codeOf: (lang) => langCode(lang) || lang,
      nameOf: langName,
    }),
  )

  function choose(group: LanguageGroup, i: number) {
    const version = group.versions.at(i % group.versions.length)!
    chosen = version.key
    onlanguage(group.code)
    send('audio', version.key)
  }
</script>

<Panel label={t('Audio language')}>
  {#each groups as g (g.code)}
    {const on = $derived(g.index >= 0)}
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
    <p class="p-4 text-sm text-white/60">{t('Only one audio track.')}</p>
  {/each}
</Panel>
