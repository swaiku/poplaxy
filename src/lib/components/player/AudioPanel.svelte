<script lang="ts">
  import { t } from '$lib/i18n'
  import { langCode, langName, player, send } from '$lib/player/engine.svelte'
  import { groupByLanguage, type LanguageGroup } from '$lib/player/tracks'
  import { app } from '$lib/state/app.svelte'
  import type { TrackId } from '$lib/types'
  import Panel from './Panel.svelte'
  import VersionsPanel from './VersionsPanel.svelte'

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
    const { key } = group.versions[i]
    chosen = key
    onlanguage(group.code)
    send('audio', key)
  }
</script>

{#if groups.length}
  <VersionsPanel id="audio" label={t('Audio language')} {groups} group={groups.find((g) => g.index >= 0)} onchoose={choose} />
{:else}
  <Panel label={t('Audio language')}><p class="px-4 py-2 text-sm text-faint">{t('Only one audio track.')}</p></Panel>
{/if}
