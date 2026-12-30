<script lang="ts">
  import { t } from '$lib/i18n'
  import { phone, screenHeight } from '$lib/platform'
  import { active } from '$lib/state/addons.svelte'
  import { app, setPref } from '$lib/state/app.svelte'
  import type { Criterion } from '$lib/types'
  import { capitalized } from '$lib/utils/languages'
  import Group from './Group.svelte'
  import Heading from './Heading.svelte'
  import Select from './Select.svelte'
  import Sortable from './Sortable.svelte'
  import Version from './Version.svelte'

  // A phone that edits the settings of a TV only knows its own screen.
  const detected = phone ? '' : ` (${screenHeight() === 2160 ? '4K' : `${screenHeight()}p`})`
  const QUALITIES = [
    ['0', t('That of the screen') + detected],
    ['2160', '4K'],
    ['1080', '1080p'],
    ['720', '720p'],
    ['480', '480p'],
  ] as const
  const names = (languages: string[]) => languages.map(capitalized).join(', ') || t('none')

  const CRITERIA: Record<Criterion, { label: string; detail: string }> = {
    language: { label: t('Language'), detail: t('Your languages, dubbed or subtitled') },
    quality: { label: t('Quality'), detail: t('The best one up to the maximum') },
    addon: { label: t('Addon'), detail: t('In the order of your addons') },
  }
  const criteria = $derived(app.prefs.criteria.map((key) => ({ key, ...CRITERIA[key] })))

  const addons = $derived.by(() => {
    const found = active().filter((a) => a.manifest.resources.some((r) => (typeof r === 'string' ? r : r.name) === 'stream'))
    const all = [...new Set(found.map((a) => a.manifest.name))]
    const first = app.prefs.sources?.filter((name) => all.includes(name)) ?? []
    return [...first, ...all.filter((name) => !first.includes(name))].map((name) => ({ key: name, label: name }))
  })
</script>

<Group title={t('Preferences')} hint={t('Used by “Play”. A series keeps the same source from one episode to the next when it can.')}>
  <Select
    id="quality"
    label={t('Maximum quality')}
    options={QUALITIES}
    value={String(app.prefs.maxQuality) as (typeof QUALITIES)[number][0]}
    onchange={(v) => setPref('maxQuality', Number(v))}
  />
  <Version
    hint={t('Your languages, from the Audio and Subtitles sections: {audio}; subtitles {subs}.', {
      audio: names(app.prefs.audio),
      subs: names(app.prefs.subs),
    })}
  />
</Group>

<Heading title={t('What matters most')} hint={t('The first criterion decides, the next ones break the ties.')} />
<Sortable id="criterion" items={criteria} detail={(c) => c.detail} onsort={(keys) => setPref('criteria', keys as Criterion[])} />

{#if addons.length > 1}
  <h2 class="text-lg font-bold">{t('Addons, by priority')}</h2>
  <Sortable id="source" items={addons} onsort={(keys) => setPref('sources', keys)} />
{/if}
