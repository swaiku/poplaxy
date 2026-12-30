<script lang="ts">
  import { platform } from '$lib/platform'
  import { t } from '$lib/i18n'
  import { Cast, House, Film, Tv, Radio, Search, Settings } from '@lucide/svelte'
  import { app } from '$lib/state/app.svelte'
  import { cast } from '$lib/player/cast.svelte'
  import Avatar from './Avatar.svelte'
  import CastDialog from './CastDialog.svelte'
  import NowPlaying from './radio/NowPlaying.svelte'
  import Torii from './Torii.svelte'
  import { watching } from '$lib/state/profiles.svelte'
  import { radio } from '$lib/state/listening.svelte'
  import { layout } from '$lib/state/layout.svelte'
  import { openTab, push } from '$lib/state/navigation'
  import logo from '../../assets/logo.svg'
  import mark from '../../assets/mark.svg'
  import { timer } from '$lib/utils/timer'
  import { focusFirst, usingMouse } from '$lib/utils/remote'

  interface Tab {
    id: string
    label: string
    icon: typeof House | typeof Torii
    page: 'home' | 'search' | 'radio' | 'settings'
    props: { type?: string }
  }
  const search: Tab = { id: 'search', label: t('Explore'), icon: Search, page: 'search', props: {} }
  const settings: Tab = { id: 'settings', label: t('Settings'), icon: Settings, page: 'settings', props: {} }
  const all: Tab[] = [
    { id: 'home', label: t('Home'), icon: House, page: 'home', props: {} },
    { id: 'movies', label: t('Movies'), icon: Film, page: 'home', props: { type: 'movie' } },
    { id: 'series', label: t('Series'), icon: Tv, page: 'home', props: { type: 'series' } },
    { id: 'anime', label: t('Anime'), icon: Torii, page: 'home', props: { type: 'anime' } },
  ]
  const radioTab: Tab = { id: 'radio', label: t('Radio'), icon: Radio, page: 'radio', props: {} }
  const tabs = $derived([
    ...all.filter(({ props }) => !app.prefs.hiddenTabs?.some((x) => x === props.type)),
    ...(app.prefs.radio ? [radioTab] : []),
  ])
  const people = $derived(watching())
  const names = $derived(people.map((p) => p.name).join(', '))
  const side = $derived(app.prefs.menu === 'side' && !platform.touch)
  const current = $derived(app.stack[0])

  let casting = $state(false)

  // With the remote (or a keyboard), stopping on a tab opens it, except the settings. With a mouse, hovering is not enough.
  const DWELL = 250 // ms
  const dwelling = timer()
  const open = (tab: Tab, stay?: boolean) => openTab(tab.page, tab.props as Record<string, never>, stay)
  // Like in every app of a phone, the open tab goes back up.
  const toTop = () =>
    platform.touch
      ? document.querySelector('main:first-of-type :is(.vt-rows, .vt-content)')?.scrollTo({ top: 0, behavior: 'smooth' })
      : focusFirst()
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
        ? `h-10! w-10 justify-center px-0! ${tab === search ? 'docked:h-12! docked:w-12' : ''}`
        : `h-10! px-4! narrow:px-2.5! docked:h-12! docked:narrow:px-3.5!`} {active ? '' : 'text-soft'}"
    aria-current={active ? 'page' : undefined}
    title={iconOnly && !side ? tab.label : undefined}
    onfocus={(e) => dwell(e.currentTarget, tab, active)}
    onclick={() => (dwelling.clear(), active ? toTop() : open(tab))}
  >
    {#if active}<span class="{iconOnly && !side ? '' : 'vt-pill'} absolute inset-0 -z-1 bg-white/20 {side ? 'rounded-2xl' : 'rounded-full'}"
      ></span>{/if}
    <tab.icon class={iconOnly || side ? 'size-5' : 'size-4 narrow:size-5'} /><span
      class={side
        ? ''
        : iconOnly
          ? 'sr-only'
          : radio.open
            ? 'not-tv:max-[1150px]:sr-only'
            : app.prefs.radio
              ? 'not-tv:max-[1060px]:sr-only'
              : 'not-tv:max-[960px]:sr-only'}>{tab.label}</span
    >
  </button>
{/snippet}

<!-- For the mouse and the fingers: the arrows already have the tab right next to it. -->
{#snippet brand(src: string, size: string)}
  {const home = $derived(current.page === 'home' && !current.props.type)}
  <button
    id="nav-logo"
    tabindex="-1"
    class="cursor-pointer outline-none {size}"
    aria-label={t('Home')}
    onclick={() => (home ? toTop() : open(all[0]))}><img {src} alt="Poplaxy" class="h-full max-w-full object-contain object-left" /></button
  >
{/snippet}

{#snippet who()}
  <button
    id="nav-profile"
    class="pill justify-center px-0! {side ? 'h-14! w-18 rounded-2xl!' : 'h-10! min-w-10'}"
    aria-label={t('Change profile, {name}', { name: names })}
    title={names}
    onclick={() => push('profiles', {})}
    ><span class="flex -space-x-2 px-1.5"
      >{#each people.slice(0, 3) as profile (profile.id)}<Avatar {profile} />{/each}</span
    ></button
  >
{/snippet}

{#snippet screens()}
  <div class="frosted isolate rounded-full p-1">{@render button(search, true)}</div>
  <div class="frosted isolate flex rounded-full p-1">
    {#each tabs as tab (tab.id)}{@render button(tab)}{/each}
  </div>
{/snippet}

{#snippet corner()}
  {#if radio.open}<NowPlaying />{/if}
  {#if platform.castTo}
    <div class="frosted isolate rounded-full p-1">
      <button
        id="nav-cast"
        class="pill h-10! w-10 justify-center px-0! {cast.on ? 'text-accent' : 'text-soft'}"
        aria-label={cast.on ? t('Connected to {name}', { name: cast.name }) : t('Play on a TV')}
        onclick={() => (casting = true)}><Cast class="size-5" /></button
      >
    </div>
  {/if}
  <div class="frosted isolate flex rounded-full p-1">{@render who()}{@render button(settings, true)}</div>
{/snippet}

{#if casting}<CastDialog onclose={() => (casting = false)} />{/if}
{#if side}
  <nav
    class="vt-nav absolute inset-y-0 -left-(--side) isolate z-10 flex w-(--side) flex-col items-center justify-between py-6"
    data-block-exit="up down left"
  >
    {@render brand(mark, 'h-11 short:h-8')}
    <div class="flex flex-col gap-2 short:gap-0">
      {#each [search, ...tabs] as tab (tab.id)}{@render button(tab)}{/each}
    </div>
    <div class="flex flex-col gap-2 short:gap-0">
      {#if radio.open}<div class="mb-2 self-center short:mb-0"><NowPlaying /></div>{/if}
      {@render who()}{@render button(settings)}
    </div>
  </nav>
{:else if layout.docked}
  <!-- Under the thumb: the screens. At the top: what is only needed now and then. -->
  <header
    class="pointer-events-none absolute inset-x-0 top-3 z-10 flex items-center gap-2 px-(--gutter) *:pointer-events-auto {platform.titleBar
      ? 'pr-32'
      : ''}"
  >
    {@render brand(logo, 'mr-auto h-8 min-w-0')}
    {@render corner()}
  </header>
  <nav
    class="vt-nav pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center gap-2 *:pointer-events-auto"
    data-block-exit="left right"
  >
    {@render screens()}
  </nav>
{:else}
  <!-- Full width, but clicks go through: the top of the window also moves it (Chrome.svelte). -->
  <nav
    class="vt-nav pointer-events-none absolute inset-x-0 top-6 z-10 flex justify-center gap-2 *:pointer-events-auto"
    data-block-exit="left right"
  >
    <!-- Shrinks in a small window rather than going under the tabs, about 31rem wide in the middle, 37rem with the radio. -->
    {@render brand(
      logo,
      `absolute top-1 left-(--gutter) h-9 ${app.prefs.radio ? 'max-w-[calc(50%-19.5rem-var(--gutter))]' : 'max-w-[calc(50%-16.5rem-var(--gutter))]'}`,
    )}
    {@render screens()}
    <!-- On Linux the corner is taken by the window buttons, whose size is in px. -->
    <div class="absolute flex gap-2 {platform.titleBar ? 'right-[128px]' : 'right-6'}">
      {@render corner()}
    </div>
  </nav>
{/if}
