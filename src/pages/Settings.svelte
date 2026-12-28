<script lang="ts">
  import {
    Archive,
    AudioLines,
    Captions,
    ChevronLeft,
    ChevronRight,
    GalleryVerticalEnd,
    Info,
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
  import About from '$lib/components/settings/About.svelte'
  import Addons from '$lib/components/settings/Addons.svelte'
  import Audio from '$lib/components/settings/Audio.svelte'
  import Backup from '$lib/components/settings/Backup.svelte'
  import Cards from '$lib/components/settings/Cards.svelte'
  import Catalogs from '$lib/components/settings/Catalogs.svelte'
  import Integrations from '$lib/components/settings/Integrations.svelte'
  import Interface from '$lib/components/settings/Interface.svelte'
  import Phone from '$lib/components/settings/Phone.svelte'
  import Playback from '$lib/components/settings/Playback.svelte'
  import Profiles from '$lib/components/settings/Profiles.svelte'
  import Sources from '$lib/components/settings/Sources.svelte'
  import Subtitles from '$lib/components/settings/Subtitles.svelte'
  import { t } from '$lib/i18n'
  import { phone, platform } from '$lib/platform'
  import { layout } from '$lib/state/layout.svelte'
  import { usingMouse } from '$lib/utils/remote'

  // `group`: title shown above the first section of a category.
  const sections: { id: string; label: string; icon: typeof Puzzle; content: Component; group?: string }[] = [
    { id: 'addons', label: t('Addons'), icon: Puzzle, content: Addons, group: t('Content') },
    { id: 'catalogs', label: t('Catalogs'), icon: LayoutList, content: Catalogs },
    { id: 'integrations', label: t('Integrations'), icon: Plug, content: Integrations },
    { id: 'playback', label: t('Player'), icon: Play, content: Playback, group: t('Playback') },
    { id: 'sources', label: t('Sources'), icon: Server, content: Sources },
    { id: 'audio', label: t('Audio'), icon: AudioLines, content: Audio },
    { id: 'subtitles', label: t('Subtitles'), icon: Captions, content: Subtitles },
    { id: 'display', label: t('Interface'), icon: PanelLeft, content: Interface, group: t('App') },
    { id: 'cards', label: t('Posters'), icon: GalleryVerticalEnd, content: Cards },
    { id: 'profiles', label: t('Profiles'), icon: Users, content: Profiles },
  ]
  if (platform.phoneSetup) sections.push({ id: 'phone', label: t('Phone'), icon: Smartphone, content: Phone })
  if (platform.files) sections.push({ id: 'backup', label: t('Backup'), icon: Archive, content: Backup })
  sections.push({ id: 'about', label: t('About'), icon: Info, content: About })
  let section = $state(sessionStorage.getItem('settings') ?? 'addons')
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

  const Content = $derived(sections.find((x) => x.id === section)!.content)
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

<div class="vt-content scroller {layout.docked ? 'below-menu' : 'h-full'} phone:h-auto">
  <!-- The sections and their content scroll separately, below the top menu. In a small window and on a phone, the page does. -->
  <div
    class="mx-auto flex h-full max-w-5xl gap-6 pt-20 side:pt-4 docked:px-[max(var(--safe-left),var(--safe-right))] narrow:h-auto narrow:flex-col narrow:px-(--gutter) narrow:pt-28 narrow:pb-8 docked:pt-0 docked:narrow:px-(--gutter) docked:narrow:pt-4 phone:pt-14 phone:pb-10"
  >
    <!-- With the remote, stopping on a section opens it, like the tabs of the menu. -->
    <nav
      bind:this={bar}
      onscroll={look}
      class="flex w-60 shrink-0 flex-col gap-1 overflow-y-auto px-4 pt-8 pb-8 [scrollbar-width:none] *:shrink-0 narrow:w-full narrow:overflow-visible narrow:p-0 narrow:flex-row narrow:flex-wrap docked:narrow:-mx-(--gutter) docked:narrow:w-auto docked:narrow:flex-nowrap docked:narrow:overflow-x-auto docked:narrow:px-(--gutter) phone:sticky phone:top-14 phone:z-30 phone:-mx-(--gutter) phone:w-auto phone:flex-nowrap phone:overflow-x-auto! phone:self-stretch phone:border-b phone:border-white/10 phone:bg-base-100 phone:p-2!"
      aria-label={t('Settings')}
      data-block-exit="down"
    >
      {#if phone}{@render arrow('left')}{/if}
      {#each sections as { id, label, icon: Icon, group } (id)}
        {const active = $derived(section === id)}
        {#if group}<p
            class="mt-4 mb-1 px-5 text-xs font-semibold tracking-wide text-white/50 uppercase first:mt-0 narrow:hidden phone:hidden"
          >
            {group}
          </p>{/if}
        <button
          id="settings-{id}"
          data-first={active || undefined}
          class="{phone
            ? 'flex h-14 min-w-18 flex-1 shrink-0 flex-col items-center justify-center gap-1 rounded-box text-[0.68rem] font-semibold whitespace-nowrap'
            : 'pill'} {active ? 'bg-white/20' : 'text-white/70'}"
          aria-current={active ? 'true' : undefined}
          onfocus={() => usingMouse() || (section = id)}
          onclick={() => (section = id)}><Icon class="size-5" />{label}</button
        >
      {/each}
      {#if phone}{@render arrow('right')}{/if}
    </nav>

    {#key section}
      <!-- Going down from the last line does not leave for the list of sections. -->
      <section
        data-block-exit="down"
        class="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-8 pb-8 [scrollbar-width:none] *:shrink-0 narrow:overflow-visible narrow:p-0"
      >
        <Content />
      </section>
    {/key}
  </div>
</div>
