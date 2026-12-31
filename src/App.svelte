<script lang="ts">
  import { t } from '$lib/i18n'
  import type { PageName } from '$lib/types'
  import { tick, untrack } from 'svelte'
  import type { Component } from 'svelte'
  import { fly } from 'svelte/transition'
  import { ArrowLeft } from '@lucide/svelte'
  import { refreshAddons } from '$lib/state/addons.svelte'
  import { letCasts, phone, platform } from '$lib/platform'
  import { tellDiscordBrowsing } from '$lib/player/discord.svelte'
  import { app, tell, toast } from '$lib/state/app.svelte'
  import { radio } from '$lib/state/listening.svelte'
  import { layout } from '$lib/state/layout.svelte'
  import { back } from '$lib/state/navigation'
  import { receiver } from '$lib/state/receiver.svelte'
  import { followSimkl } from '$lib/state/simkl.svelte'
  import { followTint } from '$lib/state/tint.svelte'
  import { checkUpdate } from '$lib/state/update.svelte'
  import { startRemote, focus, focusFirst } from '$lib/utils/remote'
  import Chrome from '$lib/components/Chrome.svelte'
  import Intro, { wanted } from '$lib/components/Intro.svelte'
  import Cast from './pages/Cast.svelte'
  import CastRequest from '$lib/components/CastRequest.svelte'
  import Player from './pages/Player.svelte'
  import Nav from '$lib/components/Nav.svelte'
  import RadioPlayer from '$lib/components/radio/RadioPlayer.svelte'
  import Home from './pages/Home.svelte'
  import Search from './pages/Search.svelte'
  import Radio from './pages/Radio.svelte'
  import Listen from './pages/Listen.svelte'
  import Settings from './pages/Settings.svelte'
  import Profiles from './pages/Profiles.svelte'
  import Welcome from './pages/Welcome.svelte'
  import Catalog from './pages/Catalog.svelte'
  import Genre from './pages/Genre.svelte'
  import Detail from './pages/Detail.svelte'
  import Sources from './pages/Sources.svelte'

  const pages: Record<PageName, Component<any>> = {
    home: Home,
    search: Search,
    radio: Radio,
    listen: Listen,
    settings: Settings,
    profiles: Profiles,
    welcome: Welcome,
    genre: Genre,
    catalog: Catalog,
    detail: Detail,
    sources: Sources,
    player: Player,
    cast: Cast,
  }

  let intro = $state(wanted)
  let veiled = $state(wanted && platform.slow) // the chip of a TV cannot draw the page and the opening at once

  if (phone) {
    document.documentElement.classList.add('phone', 'mouse')
    tell('read')
  } else {
    startRemote()
    refreshAddons()
  }

  $effect(() => void letCasts(!!app.prefs.castable))
  tellDiscordBrowsing()
  followSimkl()
  followTint()

  // After the opening, which would hide the dialog.
  $effect(() => {
    if (!phone && !intro) untrack(checkUpdate)
  })

  // Before painting: the menu changes side without a jump.
  $effect.pre(() => void document.documentElement.classList.toggle('side', !phone && !platform.touch && app.prefs.menu === 'side'))
  $effect.pre(() => void document.documentElement.classList.toggle('docked', layout.docked))
  $effect.pre(() => void document.documentElement.classList.toggle('solid', platform.slow || !!app.prefs.solid))
  $effect.pre(() => document.documentElement.style.setProperty('--zoom', String(app.prefs.zoom)))

  // The pages below stay mounted: going back is instant and finds its place again.
  const top = $derived(app.stack.at(-1)!)
  $effect(() => {
    const entry = top
    if (!phone && !veiled)
      tick().then(() => {
        const target = entry.focus?.isConnected ? entry.focus : entry.tab && document.getElementById(entry.tab)
        // Under a finger the page is still where it was left.
        if (platform.touch && entry.focus?.isConnected) (entry.focus as HTMLElement).focus({ preventScroll: true })
        else if (target) focus(target as HTMLElement, true)
        else focusFirst()
      })
  })

  window.__small = (small) => {
    radio.small = small
    document.documentElement.classList.toggle('small', small)
  }

  // A failure on a phone only shows there: at least say it.
  const onerror = (e: Event) => phone && toast(t('Error: {message}', { message: (e as ErrorEvent).message }))
  // Back on the page: the TV may have changed in the meantime.
  const onvisibilitychange = () => phone && !document.hidden && tell('read')
</script>

<svelte:window {onerror} />
<svelte:document {onvisibilitychange} />

{#each app.stack as entry, i (entry)}
  {const Page = $derived(pages[entry.page])}
  {const menu = $derived(i === 0 && entry.page !== 'welcome' && entry.page !== 'profiles')}
  <main
    class="absolute inset-0 overflow-clip phone:static phone:overflow-visible {menu ? 'side:left-(--side) side:overflow-visible' : ''}"
    style:content-visibility={veiled ? 'hidden' : undefined}
    inert={i !== app.stack.length - 1}
  >
    {#if phone && !app.known}
      <p class="grid h-dvh place-content-center px-(--gutter) text-center text-balance" role="status">
        {app.linked === null
          ? t('Connecting to the TV…')
          : t('The TV does not answer. Open Poplaxy on the TV, turn it on in Settings, Phone, then scan the new code.')}
      </p>
    {:else}<Page {...entry.props} />{/if}
    {#if receiver.asking && i === app.stack.length - 1}<CastRequest />{/if}
    {#if phone}
      <header class="fixed inset-x-0 top-0 z-40 bg-base-100 px-(--gutter) py-3.5">
        <h1 class="text-lg font-bold">{t('TV settings')}</h1>
        {#if app.known && !app.linked}<p class="text-sm text-soft" role="status">
            {t('TV unreachable, trying again… Your last change may not have gone through.')}
          </p>{/if}
      </header>
    {:else if menu}<Nav />{:else if i && entry.page !== 'welcome'}
      <button
        id="back-{i}"
        class="chrome icon surface vt-chrome fixed top-3 left-3 z-40"
        aria-label={t('Back')}
        title={t('Back (Esc)')}
        onclick={back}><ArrowLeft /></button
      >
    {/if}
  </main>
{/each}

{#if radio.open}<RadioPlayer />{/if}
<Chrome />
{#if intro}<Intro onshown={() => (veiled = false)} onend={() => (intro = veiled = false)} />{/if}
{#if app.toast}
  <div class="toast toast-center z-50" role="alert" transition:fly={{ y: 40, duration: 250 }}>
    <div class="alert alert-error">{app.toast}</div>
  </div>
{/if}
