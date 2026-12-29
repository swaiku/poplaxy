<script lang="ts">
  // Audio tracks or subtitles in two columns: the language, then its versions.
  import { Check, ChevronDown } from '@lucide/svelte'
  import { untrack } from 'svelte'
  import { fade } from 'svelte/transition'
  import { t } from '$lib/i18n'
  import { langName } from '$lib/player/engine.svelte'
  import { formatOf, type LanguageGroup } from '$lib/player/tracks'
  import { FADE } from '$lib/utils/motion'
  import { showsMore } from '$lib/utils/overflow'

  interface Props {
    /** Start of the ids. */
    id: string
    label: string
    groups: LanguageGroup[]
    /** The one that is on. */
    group?: LanguageGroup
    /** Languages always in view, with the one that is on; the others are folded. All of them without it. */
    preferred?: string[]
    onchoose: (group: LanguageGroup, i: number) => void
    /** Missing when they cannot be turned off. */
    onoff?: () => void
  }
  let { id, label, groups, group, preferred, onchoose, onoff }: Props = $props()

  // The one that was on when the panel opened too: the lines then stay in place.
  const opened = untrack(() => group?.code)
  const main = $derived(groups.filter((g) => !preferred || preferred.includes(g.code) || g.code === opened))
  const others = $derived(groups.filter((g) => !main.includes(g)))
  let unfolded = $state(false)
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
    {#if checked}<Check class="size-4 shrink-0" />{/if}
  </button>
{/snippet}

{#snippet languages(list: LanguageGroup[])}
  {#each list as g (g.code)}
    {const on = $derived(g === group)}
    {const forced = $derived(on && g.versions[g.index].forced)}
    <!-- Only the forced lines are on: choosing the language brings the full subtitles. -->
    {@render line(
      `${id}-lang-${g.code}`,
      on,
      langName(g.versions[0].lang),
      () => (on && !forced) || onchoose(g, 0),
      forced ? t('Foreign passages only') : undefined,
    )}
  {/each}
{/snippet}

<div
  data-modal
  role="dialog"
  aria-label={label}
  class="surface above-bar flex h-88 max-h-[calc(100vh-13rem)] touch:max-h-[calc(100vh-7.75rem)] w-144 max-w-[calc(100vw-1.5rem)] gap-2 rounded-3xl p-3 narrow:h-auto narrow:flex-col narrow:overflow-auto"
  transition:fade={{ duration: FADE.panel }}
>
  <section class="flex min-h-0 min-w-0 flex-1 flex-col narrow:flex-none">
    <h2 class="px-4 py-2 text-sm font-bold">{label}</h2>
    <div {@attach showsMore} class="scroller min-h-0 flex-1" role="radiogroup" aria-label={label}>
      {#if onoff}{@render line(`${id}-off`, !group, t('Off'), onoff)}{/if}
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
            `${id}-version-${i}`,
            i === group.index,
            v.detail || t('Version {n}', { n: i + 1 }),
            () => onchoose(group, i),
            v.forced ? t('Foreign passages only') : v.subtitle ? v.subtitle.addon : t('In the file'),
            formatOf(v.codec),
          )}
        {/each}
      {:else}
        <p class="px-4 py-2 text-sm text-faint">{t('Choose a language.')}</p>
      {/if}
    </div>
  </section>
</div>
