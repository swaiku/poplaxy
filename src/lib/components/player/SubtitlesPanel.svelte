<script lang="ts">
  // Subtitles of the file and of the addons.
  import { t } from '$lib/i18n'
  import { langCode, langName, player, send } from '$lib/player/engine.svelte'
  import { groupByLanguage, type LanguageGroup } from '$lib/player/tracks'
  import { app } from '$lib/state/app.svelte'
  import type { Subtitle, TrackId } from '$lib/types'
  import VersionsPanel from './VersionsPanel.svelte'

  interface Props {
    /** Subtitles from the addons. */
    externals: Subtitle[]
    /** Choice made during this playback, shown without waiting for the engine. */
    chosen?: TrackId
    /** `no` when turned off, empty when only the forced lines were chosen: the settings then decide for the next episodes. */
    onlanguage: (code: string) => void
  }
  let { externals, chosen = $bindable(), onlanguage }: Props = $props()

  const tracks = $derived(player.tracks.filter((x) => x.type === 'sub'))
  const current = $derived(tracks.find((x) => x.selected))
  const groups = $derived(
    groupByLanguage(tracks, externals, {
      selected: chosen ?? (current?.external || current?.id),
      preferred: app.prefs.subs,
      codeOf: (lang) => langCode(lang) || lang,
      nameOf: langName,
    }),
  )
  const off = $derived(chosen === 'no' || (!chosen && !current))
  const group = $derived(off ? undefined : groups.find((g) => g.index >= 0))

  function choose(g: LanguageGroup, i: number) {
    const version = g.versions[i]
    chosen = version.key
    onlanguage(version.forced ? '' : g.code)
    if (version.subtitle) send('addsub', { url: version.subtitle.url, lang: version.lang })
    else send('sub', version.key)
  }
  function turnOff() {
    chosen = 'no'
    onlanguage('no')
    send('sub', null)
  }
</script>

<VersionsPanel id="sub" label={t('Subtitles')} {groups} {group} preferred={app.prefs.subs} onchoose={choose} onoff={turnOff} />
