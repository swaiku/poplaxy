<script lang="ts">
  // First start, step by step. Every choice is one of the settings, and each step can be passed.
  import { ArrowLeft } from '@lucide/svelte'
  import { onMount, tick } from 'svelte'
  import logo from '../assets/logo.svg'
  import { t } from '$lib/i18n'
  import { platform } from '$lib/platform'
  import Addons from '$lib/components/settings/Addons.svelte'
  import Discord from '$lib/components/settings/Discord.svelte'
  import Group from '$lib/components/settings/Group.svelte'
  import Integrations from '$lib/components/settings/Integrations.svelte'
  import Language from '$lib/components/settings/Language.svelte'
  import Languages from '$lib/components/settings/Languages.svelte'
  import Phone from '$lib/components/settings/Phone.svelte'
  import Profiles from '$lib/components/settings/Profiles.svelte'
  import QrDialog from '$lib/components/settings/QrDialog.svelte'
  import Tabs from '$lib/components/settings/Tabs.svelte'
  import Version from '$lib/components/settings/Version.svelte'
  import { app, save, setPref } from '$lib/state/app.svelte'
  import { back, closeFirst, openTab } from '$lib/state/navigation'
  import { focus, focusFirst, usingMouse } from '$lib/utils/remote'

  const STEPS = [
    {
      id: 'hello',
      title: t('Welcome to Poplaxy'),
      text: t('A few choices to make it yours. Everything can be passed, and changed later in the settings.'),
    },
    {
      id: 'tastes',
      title: t('What do you like?'),
      text: t('Choose the tabs of your menu. The radio is off: turn it on to listen to stations from all over the world.'),
    },
    {
      id: 'languages',
      title: t('In which language?'),
      text: t('Poplaxy picks the source, the audio and the subtitles from this.'),
    },
    {
      id: 'addons',
      title: t('Your addons'),
      text: t(
        'WatchHub opens a title on Netflix, Prime Video and others. Subtitles and Free movies are included but off: turn on the ones you want. You can also add your own addons, for videos you have the right to watch.',
      ),
    },
    {
      id: 'integrations',
      title: t('To go further'),
      text: t('Two free services. TMDB is recommended if you do not read English: it translates the titles and descriptions.'),
    },
    ...(platform.discord
      ? [
          {
            id: 'discord',
            title: t('Share on Discord?'),
            text: t('It is off unless you turn it on. It only works while the Discord app is open on this computer.'),
          },
        ]
      : []),
    // Last: a profile added here starts with everything chosen before.
    {
      id: 'profiles',
      title: t('Your profile'),
      text: t('Give it a name and a picture, and add one for each person who watches here. Guests always have theirs.'),
    },
  ]
  let at = $state(0)
  const step = $derived(STEPS[at])
  const last = $derived(at === STEPS.length - 1)
  let content: HTMLElement
  let next: HTMLElement

  // Coming down with the remote lands on "Continue", not on "Skip everything", which is closer.
  const enter = (e: FocusEvent) => !usingMouse() && content.contains(e.relatedTarget as Node | null) && focus(next)

  async function go(to: number) {
    at = to
    await tick()
    content.scrollTo({ top: 0 })
    focusFirst()
  }
  function finish() {
    save('welcome', 'done')
    openTab('home', {})
  }
  onMount(() =>
    closeFirst(() => {
      if (!at) return false
      go(at - 1)
      return true
    }),
  )
</script>

<div class="vt-content flex h-full flex-col">
  <div bind:this={content} class="scroller min-h-0 flex-1">
    <div class="mx-auto flex max-w-3xl flex-col gap-6 px-(--gutter) pt-16 pb-10">
      <img src={logo} alt="Poplaxy" class="h-10 self-start" />
      <div>
        <p class="text-sm font-semibold text-faint">{t('Step {step} of {count}', { step: at + 1, count: STEPS.length })}</p>
        <h1 class="mt-1 page-title">{step.title}</h1>
        <p class="mt-3 text-soft">{step.text}</p>
      </div>
      {#if step.id === 'hello'}
        <Group title={t('Display')}><Language /></Group>
        {#if platform.phoneSetup}<Phone />{/if}
      {:else if step.id === 'tastes'}<Tabs cards />
      {:else if step.id === 'languages'}
        <Group title={t('Playback')}><Version /></Group>
        <h2 class="text-lg font-bold">{t('Audio languages, by priority')}</h2>
        <Languages id="audio" value={app.prefs.audio} onchange={(v) => setPref('audio', v)} />
        <h2 class="text-lg font-bold">{t('Subtitle languages, by priority')}</h2>
        <Languages id="sub" value={app.prefs.subs} onchange={(v) => setPref('subs', v)} />
      {:else if step.id === 'addons'}<Addons />
      {:else if step.id === 'integrations'}<Integrations />
      {:else if step.id === 'discord'}<Discord />
      {:else}<Profiles welcome />{/if}
    </div>
  </div>
  <!-- Outside of what scrolls: always one press away. -->
  <div
    class="flex shrink-0 justify-between gap-3 border-t border-white/10 px-(--gutter) py-4"
    data-block-exit="left right down"
    onfocusin={enter}
  >
    <div class="flex gap-3">
      {#if at || app.stack.length > 1}<button id="welcome-back" class="btn btn-lg" onclick={() => (at ? go(at - 1) : back())}
          ><ArrowLeft class="size-5" /><span class="narrow:sr-only">{t('Previous')}</span></button
        >{/if}
      {#if !last}<button id="welcome-skip" class="btn btn-lg btn-ghost" onclick={finish}>{t('Skip everything')}</button>{/if}
    </div>
    <button bind:this={next} id="welcome-next" data-first class="btn btn-lg btn-primary" onclick={() => (last ? finish() : go(at + 1))}
      >{last ? t("Let's go") : t('Continue')}</button
    >
  </div>
</div>
<QrDialog />
