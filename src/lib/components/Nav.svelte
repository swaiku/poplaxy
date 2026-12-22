<script lang="ts">
  import { platform } from '$lib/platform'
  import { t } from '$lib/i18n'
  import { House, Film, Tv, Search, Settings } from '@lucide/svelte'
  import { app } from '$lib/state/app.svelte'
  import { openTab } from '$lib/state/navigation'
  import logo from '../../assets/logo.svg'
  import mark from '../../assets/mark.svg'
  import { timer } from '$lib/utils/timer'
  import { focusFirst, usingMouse } from '$lib/utils/remote'

  interface Tab {
    id: string
    label: string
    icon: typeof House
    page: 'home' | 'search' | 'settings'
    props: { type?: string }
  }
  const search: Tab = { id: 'search', label: t('Search'), icon: Search, page: 'search', props: {} }
  const settings: Tab = { id: 'settings', label: t('Settings'), icon: Settings, page: 'settings', props: {} }
  const tabs: Tab[] = [
    { id: 'home', label: t('Home'), icon: House, page: 'home', props: {} },
    { id: 'movies', label: t('Movies'), icon: Film, page: 'home', props: { type: 'movie' } },
    { id: 'series', label: t('Series'), icon: Tv, page: 'home', props: { type: 'series' } },
  ]
  const side = $derived(app.prefs.menu === 'side')
  const current = $derived(app.stack[0])

  // With the remote (or a keyboard), stopping on a tab opens it, except the settings. With a mouse, hovering is not enough.
  const DWELL = 250 // ms
  const dwelling = timer()
  const open = (tab: Tab, stay?: boolean) => openTab(tab.page, tab.props as Record<string, never>, stay)
  function dwell(el: HTMLElement, tab: Tab, active: boolean) {
    dwelling.clear()
    if (active || tab === settings || usingMouse()) return
    dwelling.start(() => document.activeElement === el && open(tab, true), DWELL)
  }
</script>

{#snippet button(tab: Tab, iconOnly = false)}
  {const active = $derived(current.page === tab.page && current.props.type === tab.props.type)}
  <button
    id="nav-{tab.id}"
    data-first={active || undefined}
    class="pill relative {side
      ? 'h-14! w-18 flex-col justify-center gap-1! rounded-2xl! px-0! text-xs!'
      : iconOnly
        ? 'h-10! w-10 justify-center px-0!'
        : 'h-10! px-4!'} {active ? '' : 'text-white/70'}"
    aria-current={active ? 'page' : undefined}
    title={iconOnly && !side ? tab.label : undefined}
    onfocus={(e) => dwell(e.currentTarget, tab, active)}
    onclick={() => (dwelling.clear(), active ? focusFirst() : open(tab))}
  >
    {#if active}<span class="{iconOnly && !side ? '' : 'vt-pill'} absolute inset-0 -z-1 bg-white/20 {side ? 'rounded-2xl' : 'rounded-full'}"
      ></span>{/if}
    <tab.icon class={iconOnly || side ? 'size-5' : 'size-4 narrow:size-5'} /><span
      class={side ? '' : iconOnly ? 'sr-only' : 'narrow:sr-only'}>{tab.label}</span
    >
  </button>
{/snippet}

{#if side}
  <nav
    class="vt-nav absolute inset-y-0 -left-(--side) isolate z-10 flex w-(--side) flex-col items-center justify-between py-6"
    data-block-exit="up down left"
  >
    <img src={mark} alt="Séance" class="h-11 short:h-8" />
    <div class="flex flex-col gap-2 short:gap-0">
      {#each [search, ...tabs] as tab (tab.id)}{@render button(tab)}{/each}
    </div>
    {@render button(settings)}
  </nav>
{:else}
  <!-- Full width, but clicks go through: the top of the window also moves it (Chrome.svelte). -->
  <nav
    class="vt-nav pointer-events-none absolute inset-x-0 top-6 z-10 flex justify-center gap-2 *:pointer-events-auto narrow:top-3 narrow:justify-start narrow:px-3"
    data-block-exit="left right"
  >
    <img src={logo} alt="Séance" class="pointer-events-none! absolute top-1 left-(--gutter) h-9 narrow:hidden" />
    <div class="surface isolate rounded-full p-1">{@render button(search, true)}</div>
    <div class="surface isolate flex rounded-full p-1">
      {#each tabs as tab (tab.id)}{@render button(tab)}{/each}
    </div>
    <!-- On Linux the corner is taken by the window buttons. -->
    <div class="surface absolute isolate rounded-full p-1 {platform.titleBar ? 'right-32' : 'right-6 narrow:right-3'}">
      {@render button(settings, true)}
    </div>
  </nav>
{/if}
