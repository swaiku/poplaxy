<script lang="ts">
  import {
    AudioLines,
    Captions,
    GalleryVerticalEnd,
    Plug,
    LayoutList,
    PanelLeft,
    Play,
    Puzzle,
    Server,
    Smartphone,
    Users,
  } from '@lucide/svelte'
  import type { Component } from 'svelte'
  import Addons from '$lib/components/settings/Addons.svelte'
  import Audio from '$lib/components/settings/Audio.svelte'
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
  let section = $state(sessionStorage.getItem('settings') ?? 'addons')
  sessionStorage.removeItem('settings')
  const Content = $derived(sections.find((x) => x.id === section)!.content)
</script>

<div class="vt-content scroller h-full phone:h-auto">
  <div
    class="mx-auto flex max-w-5xl gap-10 px-4 pt-28 side:pt-12 pb-8 narrow:flex-col narrow:gap-6 narrow:px-(--gutter) phone:pt-14 phone:pb-10"
  >
    <!-- With the remote, stopping on a section opens it, like the tabs of the menu. -->
    <nav
      class="flex w-52 shrink-0 flex-col gap-1 self-start narrow:w-full narrow:flex-row narrow:flex-wrap phone:sticky phone:top-14 phone:z-30 phone:-mx-(--gutter) phone:w-auto phone:flex-nowrap phone:overflow-x-auto phone:[scrollbar-width:none] phone:self-stretch phone:border-b phone:border-white/10 phone:bg-base-100 phone:p-2"
      aria-label={t('Settings')}
      data-block-exit="down"
    >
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
    </nav>

    <section class="flex min-w-0 flex-1 flex-col gap-6">
      <Content />
    </section>
  </div>
</div>
