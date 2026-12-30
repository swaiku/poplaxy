<script lang="ts">
  import {
    Archive,
    ArrowLeftRight,
    Captions,
    ChevronLeft,
    ChevronRight,
    CircleUser,
    GalleryVerticalEnd,
    History,
    Info,
    Languages,
    Plug,
    LayoutList,
    PanelLeft,
    Play,
    Puzzle,
    Server,
    Smartphone,
    Users,
  } from '@lucide/svelte'
  import { onMount, type Component } from 'svelte'
  import mark from '../assets/mark.svg'
  import Avatar from '$lib/components/Avatar.svelte'
  import About from '$lib/components/settings/About.svelte'
  import Accounts from '$lib/components/settings/Accounts.svelte'
  import Addons from '$lib/components/settings/Addons.svelte'
  import AudioSubtitles from '$lib/components/settings/AudioSubtitles.svelte'
  import Backup from '$lib/components/settings/Backup.svelte'
  import Cards from '$lib/components/settings/Cards.svelte'
  import Catalogs from '$lib/components/settings/Catalogs.svelte'
  import HistorySettings from '$lib/components/settings/History.svelte'
  import Integrations from '$lib/components/settings/Integrations.svelte'
  import Interface from '$lib/components/settings/Interface.svelte'
  import Phone from '$lib/components/settings/Phone.svelte'
  import Playback from '$lib/components/settings/Playback.svelte'
  import Profiles from '$lib/components/settings/Profiles.svelte'
  import QrDialog from '$lib/components/settings/QrDialog.svelte'
  import Sources from '$lib/components/settings/Sources.svelte'
  import Subtitles from '$lib/components/settings/Subtitles.svelte'
  import { t } from '$lib/i18n'
  import { phone, platform } from '$lib/platform'
  import { app } from '$lib/state/app.svelte'
  import { layout } from '$lib/state/layout.svelte'
  import { watching } from '$lib/state/profiles.svelte'
  import { simkl } from '$lib/state/simkl.svelte'
  import { usingMouse } from '$lib/utils/remote'

  interface Section {
    id: string
    label: string
    icon: typeof Puzzle
    content: Component
  }
  /** Kept for the profile in use: PERSONAL in utils/profiles.ts. */
  const own: Section[] = [
    { id: 'languages', label: t('Languages'), icon: Languages, content: AudioSubtitles },
    { id: 'subtitles', label: t('Subtitles'), icon: Captions, content: Subtitles },
    { id: 'catalogs', label: t('Menu and catalogs'), icon: LayoutList, content: Catalogs },
    { id: 'cards', label: t('Posters and episodes'), icon: GalleryVerticalEnd, content: Cards },
    { id: 'history', label: t('Watch history'), icon: History, content: HistorySettings },
    ...(simkl.available || platform.discord ? [{ id: 'accounts', label: t('Accounts'), icon: CircleUser, content: Accounts }] : []),
  ]
  /** The same for everyone. */
  const shared: Section[] = [
    { id: 'addons', label: t('Addons'), icon: Puzzle, content: Addons },
    { id: 'sources', label: t('Sources'), icon: Server, content: Sources },
    { id: 'integrations', label: t('Services'), icon: Plug, content: Integrations },
    { id: 'playback', label: t('Player'), icon: Play, content: Playback },
    { id: 'display', label: t('Interface'), icon: PanelLeft, content: Interface },
    { id: 'profiles', label: t('Profiles'), icon: Users, content: Profiles },
    ...(platform.phoneSetup ? [{ id: 'phone', label: t('Phone'), icon: Smartphone, content: Phone }] : []),
    ...(platform.files ? [{ id: 'backup', label: t('Backup'), icon: Archive, content: Backup }] : []),
    { id: 'about', label: t('About'), icon: Info, content: About },
  ]
  const profile = $derived(watching()[0])
  let section = $state(sessionStorage.getItem('settings') ?? own[0].id)
  sessionStorage.removeItem('settings')

  // On a phone the sections go past the edge: an arrow on each side tells where there are more.
  let bar: HTMLElement
  let more = $state({ left: false, right: false })
  function look() {
    const { scrollLeft, clientWidth, scrollWidth } = bar
    more = { left: scrollLeft > 4, right: scrollLeft + clientWidth < scrollWidth - 4 }
  }
  onMount(() => {
    look()
    if (layout.docked) bar.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  })

  const { label: title, content: Content } = $derived([...own, ...shared].find((x) => x.id === section)!)
</script>

<svelte:window onresize={look} />

<!-- Takes no room in the bar, and stays at its edge while it scrolls. The sections can also be reached without it. -->
{#snippet arrow(side: 'left' | 'right')}
  {const Icon = $derived(side === 'left' ? ChevronLeft : ChevronRight)}
  <button
    tabindex="-1"
    aria-hidden="true"
    class="sticky z-1 grid h-14 w-14 shrink-0 items-center from-base-100 from-50% to-transparent transition-opacity {side === 'left'
      ? '-left-2 -mr-15 justify-items-start bg-linear-to-r'
      : '-right-2 -ml-15 justify-items-end bg-linear-to-l'} {more[side] ? '' : 'pointer-events-none opacity-0'}"
    onclick={() => bar.scrollBy({ left: (side === 'left' ? -0.7 : 0.7) * bar.clientWidth, behavior: 'smooth' })}
    ><Icon class="size-6" /></button
  >
{/snippet}

{#snippet entry({ id, label, icon: Icon }: Section)}
  {const active = $derived(section === id)}
  <button
    id="settings-{id}"
    data-first={active || undefined}
    class="{phone
      ? 'flex h-14 min-w-18 flex-auto shrink-0 px-2 flex-col items-center justify-center gap-1 rounded-box text-[0.68rem] font-semibold whitespace-nowrap'
      : 'pill'} {active ? 'bg-white/20' : 'text-soft'}"
    aria-current={active ? 'true' : undefined}
    onfocus={() => usingMouse() || (section = id)}
    onclick={() => (section = id)}><Icon class="size-5 shrink-0" />{label}</button
  >
{/snippet}

<div class="vt-content scroller {layout.docked ? 'below-menu' : 'h-full'} phone:h-auto">
  <!-- The sections and their content scroll separately, below the top menu. In a small window and on a phone, the page does. -->
  <div
    class="mx-auto flex h-full max-w-5xl gap-6 pt-20 side:pt-4 docked:px-[max(var(--safe-left),var(--safe-right))] narrow:h-auto narrow:flex-col narrow:px-(--gutter) narrow:pt-28 narrow:pb-8 docked:pt-0 docked:narrow:px-(--gutter) docked:narrow:pt-4 phone:pt-14 phone:pb-10"
  >
    <!-- With the remote, stopping on a section opens it, like the tabs of the menu. -->
    <nav
      bind:this={bar}
      onscroll={look}
      class="flex w-64 shrink-0 flex-col gap-1 overflow-y-auto px-4 pt-8 pb-8 [scrollbar-width:none] *:shrink-0 narrow:w-full narrow:overflow-visible narrow:p-0 narrow:flex-row narrow:flex-wrap docked:narrow:-mx-(--gutter) docked:narrow:w-auto docked:narrow:flex-nowrap docked:narrow:overflow-x-auto docked:narrow:px-(--gutter) phone:sticky phone:top-14 phone:z-30 phone:-mx-(--gutter) phone:w-auto phone:flex-nowrap phone:overflow-x-auto! phone:self-stretch phone:border-b phone:border-white/10 phone:bg-base-100 phone:p-2!"
      aria-label={t('Settings')}
      data-block-exit="down"
    >
      {#if phone}{@render arrow('left')}{/if}
      <button
        id="settings-who"
        class="pill mb-1 narrow:hidden! phone:hidden!"
        aria-label={t('Change profile, {name}', { name: profile.name })}
        title={t('Change profile, {name}', { name: profile.name })}
        onclick={() => (section = 'profiles')}
        ><Avatar {profile} class="size-6 text-xs" /><span class="truncate">{profile.name}</span><ArrowLeftRight
          class="ml-auto size-4 shrink-0 opacity-60"
        /></button
      >
      {#each own as item (item.id)}{@render entry(item)}{/each}
      <p
        class="mt-4 mb-3 flex items-center gap-[0.6rem] border-t border-white/10 px-5 pt-6 text-sm font-semibold narrow:hidden phone:hidden"
      >
        <img src={mark} alt="" class="size-5" />{t('App')}
      </p>
      {#each shared as item (item.id)}{@render entry(item)}{/each}
      {#if phone}{@render arrow('right')}{/if}
    </nav>

    {#key section}
      <!-- Going down from the last line does not leave for the list of sections. -->
      <section
        data-block-exit="down"
        class="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-8 pb-8 [scrollbar-width:none] *:shrink-0 narrow:overflow-visible narrow:p-0"
      >
        <!-- Above the preview of the subtitles, whose shadow would cover it. -->
        <header class="relative z-30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 class="text-2xl font-bold">{title}</h1>
          <!-- Alone, there is nobody to tell apart. -->
          {#if app.profiles.length > 1}
            <p class="flex items-center gap-2 rounded-full bg-white/10 py-1 pr-3 pl-1.5 text-sm font-semibold text-soft">
              {#if own.some((x) => x.id === section)}
                <Avatar {profile} class="size-5 text-[0.65rem]" />{t('Only for {name}', { name: profile.name })}
              {:else}<Users class="ml-1 size-4" />{t('For all the profiles')}{/if}
            </p>
          {/if}
        </header>
        <Content />
      </section>
    {/key}
  </div>
</div>
<QrDialog />
