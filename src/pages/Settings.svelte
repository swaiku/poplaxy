<script lang="ts">
  import type { Addon } from '$lib/types'
  import { t } from '$lib/i18n'
  import { tick } from 'svelte'
  import { encode } from 'uqr'
  import {
    Puzzle,
    Captions,
    Play,
    Check,
    Smartphone,
    GripVertical,
    Plus,
    X,
    ChevronDown,
    ArrowUp,
    ExternalLink,
    PanelLeft,
  } from '@lucide/svelte'
  import { addAddon, updateAddon, removeAddon } from '$lib/state/addons.svelte'
  import { app, phone, setPref, toast } from '$lib/state/app.svelte'
  import { langName } from '$lib/player/engine.svelte'
  import { focus, usingMouse } from '$lib/utils/remote'
  import Slider from '$lib/components/Slider.svelte'
  let url = $state('')
  let busy = $state(false)
  let message = $state('')

  const sections: [id: string, label: string, icon: typeof Puzzle][] = [
    ['addons', t('Addons'), Puzzle],
    ['subtitles', t('Subtitles'), Captions],
    ['playback', t('Playback'), Play],
    ['display', t('Interface'), PanelLeft],
  ]
  if (window.android) sections.push(['phone', t('Phone'), Smartphone])
  let section = $state('addons')
  const LANGS = ['fr', 'en', 'es', 'de', 'it', 'pt', 'nl', 'pl', 'ru', 'uk', 'tr', 'ar', 'hi', 'ja', 'ko', 'zh']
  // A language kept from the player may be missing from this list.
  const subs = $derived([...new Set([...LANGS, ...(app.prefs.sub && app.prefs.sub !== 'no' ? [app.prefs.sub] : [])])])
  const others = $derived(LANGS.filter((l) => !app.prefs.audio.includes(l)))

  const cap = (l: string) => langName(l).replace(/^./, (c) => c.toUpperCase())
  let opened = $state<string | null>(null) // address of the unfolded addon
  let changed = $state('') // its new address

  async function submit(e: SubmitEvent, old?: Addon) {
    e.preventDefault()
    busy = true
    message = ''
    try {
      const name = await addAddon(old ? changed : url, old)
      message = old ? t('Settings of {name} saved.', { name }) : t('{name} is installed.', { name })
      if (old) opened = null
      else url = ''
    } catch (err) {
      toast(err instanceof Error ? t(err.message) : String(err))
    }
    busy = false
  }

  /* Audio languages: a line is picked up with OK then moved with the arrows, or dragged by its handle. */
  let list = $state<HTMLElement>()
  let held = $state<string | null>(null) // language being moved
  let adding = $state(false)
  const row = (i: number) =>
    tick().then(() =>
      focus(document.getElementById(app.prefs.audio.length ? `audio-${Math.min(i, app.prefs.audio.length - 1)}` : 'audio-add')),
    )

  function move(l: string, to: number) {
    const rest = app.prefs.audio.filter((x) => x !== l)
    if (to < 0 || to > rest.length || app.prefs.audio[to] === l) return
    setPref('audio', rest.toSpliced(to, 0, l))
  }
  function key(e: KeyboardEvent, i: number) {
    if (!held || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') return (held = null)
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    const to = e.key === 'ArrowUp' ? i - 1 : i + 1
    move(held, to)
    row(Math.max(0, to))
  }
  function drag(e: PointerEvent) {
    if (!held || !list) return
    const to = [...list.children].findIndex((li) => e.clientY < li.getBoundingClientRect().bottom)
    move(held, to < 0 ? app.prefs.audio.length - 1 : to)
  }
  function add(l: string) {
    setPref('audio', [...app.prefs.audio, l])
    adding = false
    row(Infinity)
  }
  function remove(l: string, i: number) {
    held = null
    setPref(
      'audio',
      app.prefs.audio.filter((x) => x !== l),
    )
    row(i)
  }
  // Going back first drops the held line or closes the language choice.
  app.stack.at(-1)!.onback = () => {
    const open = held || adding || opened
    held = null
    opened = null
    adding = false
    return !!open
  }

  const address = $derived(section === 'phone' ? (window.android?.phone() ?? '') : '')
  const qr = $derived(address ? encode(address, { border: 4 }) : undefined)
</script>

{#snippet option(id: string, label: string, on: boolean, onclick: () => void)}
  <button {id} class="btn" aria-pressed={on} {onclick}>
    {#if on}<span class="badge badge-sm badge-accent px-1.5"><Check class="size-3" /></span>{/if}
    <span class="inline-block first-letter:uppercase">{label}</span>
  </button>
{/snippet}

{#snippet knob(on: boolean)}
  <span class="flex h-7 w-12 shrink-0 rounded-full p-1 {on ? 'justify-end bg-accent' : 'bg-current/25'}"
    ><span class="size-5 rounded-full bg-white"></span></span
  >
{/snippet}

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
      {#each sections as [id, label, Icon] (id)}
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
      {#if section === 'addons'}
        <ul class="shrink-0 overflow-hidden rounded-box border border-white/10 bg-base-200">
          {#each app.addons as a, i (a.base)}
            {const name = $derived(a.manifest?.name ?? a.base)}
            {const open = $derived(opened === a.base)}
            <li class="border-b border-white/10 p-2 last:border-0">
              <div class="flex items-center gap-2">
                <button
                  id="addon-{i}"
                  class="btn btn-ghost h-auto min-w-0 flex-1 flex-nowrap justify-between gap-3 rounded-box px-3 py-2 text-left"
                  aria-expanded={open}
                  onclick={() => {
                    opened = open ? null : a.base
                    changed = ''
                  }}
                >
                  <span class="min-w-0 {a.off ? 'opacity-50' : ''}">
                    <span class="block truncate font-semibold">{name}</span>
                    <span class="block truncate text-sm font-normal opacity-60"
                      >{a.off ? t('Disabled') : (a.manifest?.description ?? t('Unreachable for now'))}</span
                    >
                  </span>
                  <ChevronDown class="size-5 shrink-0 opacity-60 {open ? 'rotate-180' : ''}" />
                </button>
                <button
                  id="addon-on-{i}"
                  role="switch"
                  aria-checked={!a.off}
                  aria-label={t('Enable {name}', { name })}
                  class="btn btn-ghost h-12 px-3"
                  onclick={() => updateAddon(a.base, { off: !a.off })}>{@render knob(!a.off)}</button
                >
              </div>
              {#if open}
                <div class="flex flex-col gap-3 px-3 pt-2 pb-3">
                  {#if a.manifest?.description}<p class="line-clamp-4 text-sm text-white/60">{a.manifest.description}</p>{/if}
                  {#if a.manifest?.behaviorHints?.configurable}
                    {#if window.android}
                      <p class="text-sm">{t('To change its settings, use your phone: Phone section, on the left.')}</p>
                    {:else}
                      <a
                        id="addon-configure"
                        class="btn phone:btn-lg"
                        href="{a.base}/configure"
                        target="_blank"
                        rel="noopener noreferrer"
                        onclick={(e) => {
                          if (window.linux) {
                            e.preventDefault()
                            window.linux.open(e.currentTarget.href)
                          }
                        }}>{t('Open its settings')}<ExternalLink class="size-4" /></a
                      >
                      <form class="flex flex-col gap-3" onsubmit={(e) => submit(e, a)}>
                        <label class="text-sm text-white/60" for="addon-changed"
                          >{t('Once you are done, copy the installation address the page gives you and paste it here.')}</label
                        >
                        <div class="flex gap-3 phone:flex-col">
                          <input
                            id="addon-changed"
                            class="input input-lg w-full flex-1 phone:flex-none"
                            type="text"
                            inputmode="url"
                            autocapitalize="off"
                            autocomplete="off"
                            spellcheck="false"
                            placeholder={t('New address')}
                            bind:value={changed}
                          />
                          <button id="addon-save" class="btn btn-lg" disabled={busy || !changed.trim()}>{t('Save')}</button>
                        </div>
                      </form>
                    {/if}
                  {/if}
                  <button id="addon-remove" class="btn phone:btn-lg" onclick={() => removeAddon(a.base)}
                    >{t('Remove {name}', { name })}</button
                  >
                </div>
              {/if}
            </li>
          {/each}
        </ul>
        <form class="flex shrink-0 gap-3 phone:flex-col" onsubmit={submit}>
          <input
            id="addon-url"
            class="input input-lg w-full flex-1 phone:flex-none"
            type="text"
            inputmode="url"
            autocapitalize="off"
            autocomplete="off"
            spellcheck="false"
            placeholder="https://…/manifest.json"
            aria-label={t('Address of the addon')}
            bind:value={url}
          />
          <button id="addon-add" class="btn btn-lg" disabled={busy || !url.trim()}>{t('Install')}</button>
        </form>
        <p class="text-sm text-white/60" role="status">
          {message || t('Paste the address of a Stremio addon. It sees the titles you open: only install the ones you trust.')}
        </p>
      {:else if section === 'subtitles'}
        <div>
          <h2 class="text-lg font-bold">{t('Language')}</h2>
          <p class="text-sm text-white/60">{t('Looked for in the file, then in the subtitle addons.')}</p>
        </div>
        {#if phone}
          <select
            id="sub-lang"
            class="select select-lg w-full"
            aria-label={t('Subtitle language')}
            value={app.prefs.sub ?? ''}
            onchange={(e) => setPref('sub', e.currentTarget.value || null)}
          >
            <option value="">{t('Automatic')}</option>
            <option value="no">{t('Off')}</option>
            {#each subs as l (l)}<option value={l}>{cap(l)}</option>{/each}
          </select>
        {:else}
          <div class="flex flex-wrap gap-2">
            {@render option('sub-auto', t('Automatic'), !app.prefs.sub, () => setPref('sub', null))}
            {@render option('sub-no', t('Off'), app.prefs.sub === 'no', () => setPref('sub', 'no'))}
            {#each subs as l (l)}
              {@render option(`sub-${l}`, langName(l), app.prefs.sub === l, () => setPref('sub', l))}
            {/each}
          </div>
        {/if}
        <div>
          <h2 class="flex justify-between text-lg font-bold">
            <span>{t('Size')}</span><span>{Math.round((app.prefs.subsize ?? 1) * 100)} %</span>
          </h2>
          <Slider
            id="settings-subsize"
            value={app.prefs.subsize ?? 1}
            min={0.5}
            max={2}
            step={0.1}
            label={t('Subtitle size')}
            onchange={(v) => setPref('subsize', v)}
          />
          <!-- 5.33% of the picture height: the normal size of Media3 and mpv. -->
          <p
            class="mt-3 grid h-[13vh] place-items-center overflow-hidden rounded-box bg-black leading-none whitespace-nowrap"
            style="font-size:{5.33 * (app.prefs.subsize ?? 1)}vh"
          >
            {t('Good evening!')}
          </p>
        </div>
      {:else if section === 'playback'}
        <div>
          <h2 class="text-lg font-bold">{t('Audio languages, by priority')}</h2>
          <p class="text-sm text-white/60">
            {t(
              'The first one available is used, and sources that announce it go first. Without a choice, the default language of the file is used.',
            )}
          </p>
        </div>
        <div class="shrink-0 overflow-hidden rounded-box border border-white/10 bg-base-200">
          <!-- No key: the lines stay in place and only their text changes, so the focus and the drag are never lost. -->
          <ol bind:this={list}>
            {#each app.prefs.audio as l, i}
              <li class="flex items-center gap-2 border-b border-white/10 p-2 {held === l ? 'bg-white/15' : ''}">
                <!-- Outside the button: Firefox does not send gestures to the content of a button. -->
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <span
                  class="cursor-grab touch-none p-3"
                  onpointerdown={(e) => {
                    e.preventDefault()
                    e.currentTarget.setPointerCapture(e.pointerId)
                    held = l
                  }}
                  onpointermove={drag}
                  onpointerup={() => (held = null)}
                  onpointercancel={() => (held = null)}><GripVertical class="size-5 opacity-60" /></span
                >
                {#if phone}
                  <span class="w-4 tabular-nums opacity-60">{i + 1}</span>
                  <span class="min-w-0 flex-1 truncate font-semibold">{cap(l)}</span>
                  {#if i}<button
                      id="audio-up-{i}"
                      class="btn btn-ghost btn-square size-12"
                      aria-label={t('Move {name} up', { name: langName(l) })}
                      onclick={() => move(l, i - 1)}><ArrowUp class="size-5" /></button
                    >{/if}
                {:else}
                  <button
                    id="audio-{i}"
                    class="btn btn-ghost min-w-0 flex-1 justify-start gap-3"
                    aria-pressed={held === l}
                    aria-label={t('{name}, priority {place}, move', { name: langName(l), place: i + 1 })}
                    onclick={(e) => e.detail || (held = held ? null : l)}
                    onkeydown={(e) => key(e, i)}
                  >
                    <span class="w-4 tabular-nums opacity-60">{i + 1}</span>
                    <span class="truncate">{cap(l)}</span>
                  </button>
                {/if}
                <button
                  id="audio-remove-{i}"
                  class="btn btn-ghost btn-square phone:size-12"
                  aria-label={t('Remove {name}', { name: langName(l) })}
                  onclick={() => remove(l, i)}><X class="size-5" /></button
                >
              </li>
            {/each}
          </ol>
          <div class="p-2">
            {#if phone}
              <select
                id="audio-add"
                class="select select-lg w-full"
                aria-label={t('Add a language')}
                value=""
                onchange={(e) => {
                  const l = e.currentTarget.value
                  e.currentTarget.value = ''
                  add(l)
                }}
              >
                <option value="" disabled>{t('Add a language…')}</option>
                {#each others as l (l)}<option value={l}>{cap(l)}</option>{/each}
              </select>
            {:else}
              <button
                id="audio-add"
                class="btn btn-ghost w-full justify-start gap-3"
                aria-expanded={adding}
                onclick={() => (adding = !adding)}><Plus class="size-5" />{t('Add a language')}</button
              >
              {#if adding}
                {#each others as l (l)}
                  <button id="audio-new-{l}" class="btn btn-ghost w-full justify-start pl-12" onclick={() => add(l)}
                    ><span class="inline-block first-letter:uppercase">{langName(l)}</span></button
                  >
                {/each}
              {/if}
            {/if}
          </div>
        </div>
        {#if app.prefs.audio.length > 1}
          <p class="text-sm text-white/60" role="status">
            {phone
              ? t('Drag a language by its handle, or move it up with the arrow.')
              : held
                ? t('Up and down to move, OK to drop.')
                : t('OK on a language to move it, or drag it by its handle.')}
          </p>
        {/if}
        <button
          id="skip-toggle"
          role="switch"
          aria-checked={app.prefs.skip}
          class="btn h-auto shrink-0 flex-nowrap justify-between rounded-box p-4 text-left"
          onclick={() => setPref('skip', !app.prefs.skip)}
        >
          <span>
            <span class="block font-semibold">{t('Skip the intro and the credits')}</span>
            <span class="block text-sm font-normal opacity-60"
              >{t('Asks TheIntroDB for the marks, so it receives the title you are watching.')}</span
            >
          </span>
          {@render knob(app.prefs.skip)}
        </button>
      {/if}
      {#if section === 'display'}
        <div>
          <h2 class="text-lg font-bold">{t('Menu position')}</h2>
          <p class="text-sm text-white/60">{t('At the top of the screen, or in a column on the left.')}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          {@render option('menu-top', t('Top'), app.prefs.menu !== 'side', () => setPref('menu', 'top'))}
          {@render option('menu-side', t('Side'), app.prefs.menu === 'side', () => setPref('menu', 'side'))}
        </div>
        <button
          id="sounds-toggle"
          role="switch"
          aria-checked={app.prefs.sounds}
          class="btn h-auto shrink-0 flex-nowrap justify-between rounded-box p-4 text-left"
          onclick={() => setPref('sounds', !app.prefs.sounds)}
        >
          <span>
            <span class="block font-semibold">{t('Navigation sounds')}</span>
            <span class="block text-sm font-normal opacity-60">{t('Never during playback.')}</span>
          </span>
          {@render knob(app.prefs.sounds)}
        </button>
      {/if}
      {#if section === 'phone'}
        <div>
          <h2 class="text-lg font-bold">{t('Set up from a phone')}</h2>
          <p class="text-sm text-white/60">
            {t('Scan this code with a phone on the same Wi-Fi. It gives access to the settings until Séance is closed.')}
          </p>
        </div>
        {#if qr}
          <svg
            class="size-72 rounded-box"
            viewBox="0 0 {qr.size} {qr.size}"
            shape-rendering="crispEdges"
            role="img"
            aria-label={t('QR code to {address}', { address })}
          >
            <rect width="100%" height="100%" fill="#fff" />
            <path d={qr.data.flatMap((line, y) => line.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')} />
          </svg>
          <p class="text-sm text-white/60">{t('Or open this address:')} <span class="font-semibold text-white">{address}</span></p>
        {:else}
          <p>{t('The TV is not connected to a local network.')}</p>
        {/if}
      {/if}
    </section>
  </div>
</div>
