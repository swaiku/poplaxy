<script lang="ts">
  import { showsMore } from '$lib/utils/overflow'
  // Subtitles in two columns: the language, then its versions.
  import { Check, ChevronDown } from '@lucide/svelte'
  import { untrack } from 'svelte'
  import { fade } from 'svelte/transition'
  import { FADE } from '$lib/utils/motion'
  import { t } from '$lib/i18n'
  import { langCode, langName, player, send } from '$lib/player/engine.svelte'
  import { formatOf, groupByLanguage, type LanguageGroup } from '$lib/player/tracks'
  import { app } from '$lib/state/app.svelte'
  import type { Subtitle, TrackId } from '$lib/types'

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

  // The viewer's languages, and the one that was on when the panel opened: the lines then stay in place.
  const opened = untrack(() => group?.code)
  const main = $derived(groups.filter((g) => app.prefs.subs.includes(g.code) || g.code === opened))
  const others = $derived(groups.filter((g) => !main.includes(g)))
  let unfolded = $state(false)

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

{#snippet line(id: string, checked: boolean, title: string, onclick: () => void, detail?: string, badge?: string)}
  <button {id} role="radio" aria-checked={checked} class="choice gap-2" {onclick}>
    <span class="min-w-0">
      <span class="flex items-center gap-2"
        ><span class="truncate first-letter:uppercase">{title}</span>{#if badge}<span
            class="shrink-0 rounded border border-current px-1 text-[0.6rem] font-bold opacity-60">{badge}</span
          >{/if}</span
      >
      {#if detail}<span class="block truncate text-xs opacity-60">{detail}</span>{/if}
    </span>
    {#if checked}<Check class="size-4 shrink-0 text-accent" />{/if}
  </button>
{/snippet}

{#snippet languages(list: LanguageGroup[])}
  {#each list as g (g.code)}
    {const on = $derived(g === group)}
    {const forced = $derived(on && g.versions[g.index].forced)}
    <!-- Only the forced lines are on: choosing the language brings the full subtitles. -->
    {@render line(
      `sub-lang-${g.code}`,
      on,
      langName(g.versions[0].lang),
      () => (on && !forced) || choose(g, 0),
      forced ? t('Foreign passages only') : undefined,
    )}
  {/each}
{/snippet}

<div
  data-modal
  role="dialog"
  aria-label={t('Subtitles')}
  class="surface above-bar flex h-88 max-h-[calc(100vh-13rem)] touch:max-h-[calc(100vh-7.75rem)] w-144 max-w-[calc(100vw-1.5rem)] gap-2 rounded-3xl p-3 narrow:h-auto narrow:flex-col narrow:overflow-auto"
  transition:fade={{ duration: FADE.panel }}
>
  <section class="flex min-h-0 min-w-0 flex-1 flex-col narrow:flex-none">
    <h2 class="px-4 py-2 text-sm font-bold">{t('Languages')}</h2>
    <div {@attach showsMore} class="scroller min-h-0 flex-1" role="radiogroup" aria-label={t('Languages')}>
      {@render line('sub-off', off, t('Off'), turnOff)}
      {@render languages(main)}
      {#if others.length}
        <!-- Nothing in the viewer's languages: the others are all there is. -->
        {#if main.length}
          <button id="other-languages" class="choice" aria-expanded={unfolded} onclick={() => (unfolded = !unfolded)}
            >{t('Other languages')}<ChevronDown class="size-4 opacity-60 {unfolded ? 'rotate-180' : ''}" /></button
          >
        {/if}
        {#if unfolded || !main.length}{@render languages(others)}{/if}
      {/if}
    </div>
  </section>

  <section class="flex min-h-0 min-w-0 flex-[1.3] flex-col narrow:flex-none">
    <h2 class="px-4 py-2 text-sm font-bold">{t('Versions')}</h2>
    <div {@attach showsMore} class="scroller min-h-0 flex-1" role="radiogroup" aria-label={t('Versions')}>
      {#if group}
        {#each group.versions as v, i (v.key)}
          {@render line(
            `sub-version-${i}`,
            i === group.index,
            v.detail || t('Version {n}', { n: i + 1 }),
            () => choose(group, i),
            v.forced ? t('Foreign passages only') : v.subtitle ? v.subtitle.addon : t('In the file'),
            formatOf(v.codec),
          )}
        {/each}
      {:else}
        <p class="px-4 py-2 text-sm text-white/60">{t('Choose a language.')}</p>
      {/if}
    </div>
  </section>
</div>
