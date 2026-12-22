<script lang="ts">
  import { Captions, PanelLeft, Play, Puzzle, Smartphone } from '@lucide/svelte'
  import type { Component } from 'svelte'
  import Addons from '$lib/components/settings/Addons.svelte'
  import Interface from '$lib/components/settings/Interface.svelte'
  import Phone from '$lib/components/settings/Phone.svelte'
  import Playback from '$lib/components/settings/Playback.svelte'
  import Subtitles from '$lib/components/settings/Subtitles.svelte'
  import { t } from '$lib/i18n'
  import { phone, platform } from '$lib/platform'
  import { usingMouse } from '$lib/utils/remote'

  const sections: { id: string; label: string; icon: typeof Puzzle; content: Component }[] = [
    { id: 'addons', label: t('Addons'), icon: Puzzle, content: Addons },
    { id: 'subtitles', label: t('Subtitles'), icon: Captions, content: Subtitles },
    { id: 'playback', label: t('Playback'), icon: Play, content: Playback },
    { id: 'display', label: t('Interface'), icon: PanelLeft, content: Interface },
  ]
  if (platform.phoneSetup) sections.push({ id: 'phone', label: t('Phone'), icon: Smartphone, content: Phone })
  let section = $state('addons')
  const Content = $derived(sections.find((x) => x.id === section)!.content)
</script>

<div class="vt-content scroller h-full phone:h-auto">
  <div
    class="mx-auto flex max-w-5xl gap-10 px-4 pt-28 side:pt-12 pb-8 narrow:flex-col narrow:gap-6 narrow:px-(--gutter) phone:pt-14 phone:pb-10"
  >
    <!-- With the remote, stopping on a section opens it, like the tabs of the menu. -->
    <nav
      class="flex w-52 shrink-0 flex-col gap-1 self-start narrow:w-full narrow:flex-row narrow:flex-wrap phone:sticky phone:top-14 phone:z-30 phone:-mx-(--gutter) phone:w-auto phone:flex-nowrap phone:self-stretch phone:border-b phone:border-white/10 phone:bg-base-100 phone:p-2"
      aria-label={t('Settings')}
      data-block-exit="down"
    >
      {#each sections as { id, label, icon: Icon } (id)}
        {const active = $derived(section === id)}
        <button
          id="settings-{id}"
          data-first={active || undefined}
          class="{phone ? 'flex h-14 flex-1 flex-col items-center justify-center gap-1 rounded-box text-xs font-semibold' : 'pill'} {active
            ? 'bg-white/20'
            : 'text-white/70'}"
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
