<script lang="ts">
  import { locale, t } from '$lib/i18n'
  import type { PageProps, Segment, Stream, Subtitle, TimelinePart, TrackId, Video } from '$lib/types'
  import { onMount, tick, untrack } from 'svelte'
  import { fade } from 'svelte/transition'
  import {
    Play,
    Pause,
    RotateCcw,
    RotateCw,
    SkipForward,
    Captions,
    AudioLines,
    Proportions,
    Maximize,
    Minimize,
    Volume2,
    VolumeX,
    Check,
    ChevronLeft,
    ChevronRight,
    Undo2,
    ListVideo,
  } from '@lucide/svelte'
  import { app, setPref, toast } from '$lib/state/app.svelte'
  import { fetchSegments, fetchStreams, fetchSubtitles } from '$lib/state/catalog'
  import { back } from '$lib/state/navigation'
  import { saveProgress } from '$lib/state/playback'
  import { player, send, langCode, langName } from '$lib/player/engine.svelte'
  import { episodeTag } from '$lib/i18n/format'
  import { nextEpisode } from '$lib/utils/progress'
  import { mergeSegments, splitTimeline } from '$lib/player/segments'
  import { pick, remember } from '$lib/player/streams'
  import Slider from '$lib/components/Slider.svelte'
  import { focus, mouseTracker } from '$lib/utils/remote'

  type Timer = ReturnType<typeof setTimeout>
  const props: PageProps['player'] = $props()
  const entry = app.stack.at(-1)!
  // Trailer: no resume, no next episode; when a link fails, the next one is tried.
  const others = untrack(() => props.trailers)?.slice(1)
  const meta = $state.snapshot(untrack(() => props.meta))
  let video = $state.raw<Video>($state.snapshot(untrack(() => props.video)))
  let stream = $state.raw<Stream>($state.snapshot(untrack(() => props.stream)))

  let online = $state.raw<Segment[]>([])
  let externals = $state.raw<Subtitle[]>([])
  type Panel = 'sub' | 'audio' | 'image' | 'chapters'
  let panel = $state<Panel | ''>('')
  let chosen = $state<{ sub?: TrackId; audio?: TrackId }>({}) // choice made in a panel, shown without waiting for the engine
  let aspect = $state('fit')
  let delay = $state(0)
  let undo = $state<number | null>(null) // position before a big jump, offered for a few seconds
  let countdown = $state<number | null>(null)
  let notice = $state('') // feedback of the keyboard shortcuts
  let ownFullscreen = $state(false)
  let awake = $state(true)
  let pending = $state<number | null>(null) // target while moving forward or back
  let now = $state(Date.now())
  let muted = $state(false)
  let playButton: HTMLElement
  let timeline = $state<HTMLElement>()
  let skipButton = $state<HTMLElement>()

  const pos = $derived(pending ?? player.pos)
  const shown = $derived(awake || player.paused || player.ended || !!panel)
  const next = $derived(others ? undefined : nextEpisode(meta, video))
  const segments = $derived.by(() => {
    const known = mergeSegments(player.chapters, online)
    // Series without a mark for the credits: the next episode is offered in the last 30 seconds.
    if (next && player.dur > 120 && !known.some((s) => s.type === 'credits'))
      known.push({ type: 'credits', start: player.dur - 30, end: null })
    return known
  })
  const credits = $derived(segments.find((s) => s.type === 'credits' && s.start > player.dur / 2)?.start)
  const segment = $derived(player.dur > 0 ? segments.find((s) => pos >= s.start && pos < (s.end ?? player.dur) - 1) : undefined)
  const skipLabel = $derived(
    segment &&
      (segment.type === 'credits'
        ? next
          ? t('Next episode')
          : t('Skip the credits')
        : segment.type === 'recap'
          ? t('Skip the recap')
          : t('Skip the intro')),
  )
  const parts = $derived(splitTimeline(player.dur, player.chapters, segments, video.episode ? 'Episode' : 'Movie'))
  const NAMES = { intro: 'Intro', recap: 'Recap', credits: 'Credits', '': '' }
  const partName = (p?: TimelinePart) => (p ? t(p.title || NAMES[p.type]) : '')
  const part = $derived(parts.findLast((p) => pos >= p.from) ?? parts[0])
  const named = $derived(parts.filter((p, i) => partName(p) && partName(p) !== partName(parts[i - 1])))
  const endsAt = $derived(new Date(now + (player.dur - pos) * 1000).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }))
  const clock = (time: number) => {
    const s = Math.max(0, Math.floor(time))
    const mm = String(Math.floor(s / 60) % 60).padStart(2, '0')
    return `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${mm}:${String(s % 60).padStart(2, '0')}`
  }

  /* --- Loading --- */

  let tracksDone = false
  function start(from?: number) {
    const v = video
    tracksDone = false
    chosen = {}
    aspect = 'fit'
    delay = 0
    undo = null
    stopCountdown()
    online = []
    externals = []
    send('load', {
      url: stream.url ?? '',
      title: meta.name,
      start: from ?? app.progress.find((e) => e.video.id === v.id)?.pos ?? 0,
      headers: stream.behaviorHints?.proxyHeaders?.request ?? {},
      volume: app.prefs.volume,
    })
    send('subsize', app.prefs.subsize ?? 1)
    if (others) return
    fetchSegments(meta, v).then((s) => v === video && (online = s))
    fetchSubtitles(meta.type, v.id, stream).then((s) => v === video && (externals = s))
  }

  const store = () =>
    !others &&
    player.pos > 0 &&
    player.dur > 0 &&
    saveProgress({ meta, video, pos: player.pos, dur: player.dur, credits, source: remember(stream) })

  let changing = $state(false)
  async function playNext() {
    stopCountdown()
    if (!next || changing) return
    changing = true
    const target = next
    const { streams } = await fetchStreams(meta.type, target.id)
    changing = false
    const following = pick(streams, remember(stream))
    if (!following) return toast(t('No source for the next episode'))
    store()
    stream = following
    video = target
    start()
  }

  // Audio: the first language of the list found in the file. Runs again whenever the tracks change,
  // because Media3 forgets its choice when subtitles from an addon make it open the video again.
  const spoken = (x: { lang: string }) => langCode(x.lang) || x.lang
  let picked: string | null = null // language chosen during this playback: goes before the list, without changing it
  $effect(() => {
    const tracks = player.tracks.filter((x) => x.type === 'audio')
    const lang = [picked, ...app.prefs.audio].find((l) => l !== null && tracks.some((x) => spoken(x) === l))
    const track = tracks.find((x) => spoken(x) === lang)
    if (track && !tracks.some((x) => x.selected && spoken(x) === lang)) send('audio', track.id)
  })

  // Subtitles: remembered language, track of the file first, then the one of an addon.
  $effect(() => {
    if (tracksDone || !player.tracks.length) return
    const { sub } = app.prefs
    const s = player.tracks.find((x) => x.type === 'sub' && langCode(x.lang) === sub)
    const ext = s ? undefined : externals.find((x) => langCode(x.lang) === sub)
    if (sub && sub !== 'no' && !s && !ext) return // the addons have not answered yet
    tracksDone = true
    if (sub === 'no') send('sub', null)
    else if (s && !s.selected) send('sub', s.id)
    else if (ext) send('addsub', { url: ext.url, lang: ext.lang })
  })

  $effect(() => {
    if (!player.error) return
    if (others?.length) {
      stream = { url: others.shift() }
      return untrack(start)
    }
    // Media3 adds the name of its error in brackets.
    const [, reason, code = ''] = player.error.match(/^(.*?)( \(\w+\))?$/) ?? []
    toast(t('Playback failed: {reason}', { reason: t(reason) + code }))
    untrack(leave)
  })
  $effect(() => {
    if (player.ended) untrack(() => (next ? startCountdown() : leave()))
  })
  let counter: Timer | undefined
  function startCountdown() {
    if (countdown !== null) return
    countdown = 8
    counter = setInterval(() => {
      countdown = (countdown ?? 0) - 1
      if (countdown <= 0) playNext()
    }, 1000)
  }
  function stopCountdown() {
    clearInterval(counter)
    countdown = null
  }
  const leave = () => {
    panel = ''
    if (app.stack.at(-1) === entry) back()
  }

  /* --- Controls --- */

  const moved = mouseTracker()
  let sleepTimer: Timer | undefined
  function wake() {
    awake = true
    clearTimeout(sleepTimer)
    sleepTimer = setTimeout(() => (awake = false), 3500)
  }
  const toggle = () => {
    wake()
    player.paused = !player.paused
    send('pause', player.paused)
  }
  let seekTimer: Timer | undefined
  let undoTimer: Timer | undefined
  let origin = 0
  function seekTo(to: number) {
    if (!player.dur) return
    wake()
    stopCountdown()
    if (pending === null) origin = player.pos
    const target = (pending = Math.min(Math.max(0, to), player.dur - 1))
    clearTimeout(seekTimer)
    // A single seek when the key is released, not one per press.
    seekTimer = setTimeout(() => {
      send('seek', target)
      player.pos = target
      undo = Math.abs(target - origin) > 45 ? origin : null
      pending = null
      clearTimeout(undoTimer)
      undoTimer = setTimeout(() => (undo = null), 7000)
    }, 250)
  }
  function skip() {
    if (!segment) return
    if (segment.type === 'credits' && next) return playNext()
    if (segment.end == null) {
      player.pos = segment.start + 1
      return leave()
    }
    seekTo(segment.end)
  }
  function setVolume(v: number) {
    muted = false
    setPref('volume', v)
    send('volume', v)
  }
  function mute() {
    muted = !muted
    send('volume', muted ? 0 : app.prefs.volume)
  }
  function fullscreen() {
    if (window.linux) {
      ownFullscreen = !ownFullscreen
      window.linux.window('fullscreen')
    } else if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.().catch(() => {})
  }
  let noticeTimer: Timer | undefined
  function tell(message: string) {
    notice = message
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => (notice = ''), 1200)
  }
  function wheel(e: WheelEvent) {
    if (!panel) louder(-Math.sign(e.deltaY) * 5)
  }
  function louder(step: number) {
    if (window.android) return // the remote sets the volume of the TV
    setVolume(Math.min(100, Math.max(0, app.prefs.volume + step)))
    tell(t('Volume {volume}%', { volume: app.prefs.volume }))
  }

  async function openPanel(kind: Panel) {
    if (panel === kind) return closePanel()
    panel = kind
    await tick()
    focus(
      document.querySelector<HTMLElement>('[data-modal] [aria-checked="true"]') ??
        document.querySelector<HTMLElement>('[data-modal] button, [data-modal] [role=slider]'),
      true,
    )
  }
  function closePanel() {
    if (!panel) return false
    const from = document.getElementById(`open-${panel}`)
    panel = ''
    wake()
    tick().then(() => from?.focus())
    return true
  }
  // Going back first undoes the last thing opened, and only leaves the movie in the end.
  entry.onback = () => {
    if (countdown !== null) return (stopCountdown(), true)
    if (closePanel()) return true
    if (ownFullscreen) return (fullscreen(), true)
    return false
  }

  const IMAGE = [
    ['fit', t('Original')],
    ['fill', t('Fill the screen')],
    ['stretch', t('Stretch')],
    ['16:9', '16:9'],
    ['4:3', '4:3'],
    ['2.39:1', t('Cinema 2.39:1')],
  ]

  // One line per language; the versions of a language are browsed with the arrows.
  interface Option {
    key: TrackId
    lang: string
    detail: string
    own: boolean
    pick: () => void
  }
  type Group = { code: string; name: string; items: Option[]; index: number }
  const languages = $derived.by((): Group[] => {
    if (panel !== 'sub' && panel !== 'audio') return []
    const kind = panel
    const inside: Option[] = player.tracks
      .filter((x) => x.type === kind && !x.external)
      .map((x) => ({ key: x.id, lang: x.lang, detail: x.title || t('In the file'), own: true, pick: () => send(kind, x.id) }))
    const outside: Option[] =
      kind === 'sub'
        ? externals.map((s) => ({
            key: s.url,
            lang: s.lang,
            detail: s.subtitleFileName ?? 'OpenSubtitles',
            own: false,
            pick: () => send('addsub', { url: s.url, lang: s.lang }),
          }))
        : []
    const current = player.tracks.find((x) => x.type === kind && x.selected)
    const selected = chosen[kind] ?? (current ? current.external || current.id : 'no')
    const map = new Map<string, Group>()
    for (const o of [...inside, ...outside]) {
      const code = spoken(o)
      const group = map.get(code) ?? { code, name: langName(o.lang), items: [], index: -1 }
      group.items.push(o)
      map.set(code, group)
    }
    // In the file first, then the language of the device, then English, then the others.
    const order = (g: Group) => (g.items.some((o) => o.own) ? 0 : g.code === locale ? 1 : g.code === 'en' ? 2 : 3)
    return [...map.values()]
      .map((g) => ({ ...g, index: g.items.findIndex((o) => o.key === selected) }))
      .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
  })
  const subsOff = $derived(chosen.sub === 'no' || (!chosen.sub && !player.tracks.some((x) => x.type === 'sub' && x.selected)))
  function choose(group: Group, i: number) {
    if (panel !== 'sub' && panel !== 'audio') return
    const o = group.items[(i + group.items.length) % group.items.length]
    chosen[panel] = o.key
    if (panel === 'audio') picked = group.code
    else setPref('sub', group.code || null)
    o.pick()
  }
  function noSubs() {
    chosen.sub = 'no'
    setPref('sub', 'no')
    send('sub', null)
  }

  function key(e: KeyboardEvent) {
    const stop = () => {
      e.preventDefault()
      e.stopPropagation()
    }
    const shortcuts: Record<string, () => void> = {
      '+': () => louder(5),
      '-': () => louder(-5),
      ' ': toggle,
      k: toggle,
      c: () => openPanel('sub'),
      MediaPlayPause: toggle,
      MediaPlay: toggle,
      MediaPause: toggle,
      f: fullscreen,
      m: () => {
        mute()
        tell(muted ? t('Sound off · M') : t('Sound on · M'))
      },
      MediaFastForward: () => seekTo(pos + 30),
      MediaRewind: () => seekTo(pos - 30),
    }
    const quick = shortcuts[e.key]
    if (quick) {
      stop()
      if (!e.repeat) quick()
      return
    }
    if (panel || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) return
    const side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const hidden = !shown
    wake()
    if (side && (hidden || document.activeElement === timeline)) {
      stop()
      timeline?.focus()
      seekTo(pos + side * (e.repeat ? 30 : 10))
      if (hidden) tell(side > 0 ? '+10 s · →' : '−10 s · ←')
    } else if (hidden && e.key === 'Enter' && document.activeElement !== skipButton) {
      stop()
      playButton.focus()
      toggle()
    } else if (hidden && e.key !== 'Enter') {
      stop()
      playButton.focus()
    }
  }

  // The "Skip" button takes the focus as soon as the controls are hidden, to answer a simple OK.
  $effect(() => {
    if (skipButton && !shown) skipButton.focus()
  })
  $effect(() => {
    document.documentElement.classList.toggle('idle', !shown)
    window.linux?.window(shown ? 'awake' : 'idle') // window buttons
    send('lift', shown) // the subtitles move above the controls
  })

  onMount(() => {
    document.documentElement.classList.add('playing')
    start(props.start)
    wake()
    const second = setInterval(() => (now = Date.now()), 1000)
    const saver = setInterval(store, 15000)
    addEventListener('pagehide', store)
    return () => {
      clearInterval(second)
      clearInterval(saver)
      stopCountdown()
      clearTimeout(seekTimer)
      clearTimeout(sleepTimer)
      removeEventListener('pagehide', store)
      if (!player.error) store()
      send('stop', null)
      window.linux?.window('awake')
      if (ownFullscreen) fullscreen()
      document.documentElement.classList.remove('playing', 'idle')
    }
  })
</script>

<!-- Browser: Escape leaves full screen without telling the page any other way. -->
<svelte:document onfullscreenchange={() => (ownFullscreen = !!document.fullscreenElement)} />
<svelte:window onkeydowncapture={key} onpointermove={(e) => moved(e) && wake()} />

{#snippet icon(id: string, Icon: typeof Play, label: string, onclick: () => void, open?: boolean)}
  <button {id} class="icon" aria-label={label} title={label} aria-expanded={open} {onclick}><Icon /></button>
{/snippet}
{#snippet choice(label: string, checked: boolean, onclick: () => void, more: string | number = '')}
  <button role="menuitemradio" id="choice-{label}" aria-checked={checked} class="choice" {onclick}
    ><span class="first-letter:uppercase block">{label}</span>{#if checked}<Check class="size-4" />{:else if more}<span
        class="text-xs opacity-50">{more}</span
      >{/if}</button
  >
{/snippet}

<!-- The video is behind this transparent page. A click next to an open panel closes it, without touching playback. -->
<button
  tabindex="-1"
  data-surface
  class="absolute inset-0 cursor-[inherit]"
  aria-label={t('Play or pause')}
  onclick={() => (panel ? closePanel() : toggle())}
  ondblclick={fullscreen}
  onwheel={wheel}
></button>

<div class="pointer-events-none absolute inset-0 transition-opacity duration-250 {shown ? '' : 'opacity-0'}">
  <div class="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-black/60 to-transparent"></div>
  <div class="absolute top-3 flex h-11 flex-col justify-center left-18">
    <h1 class="max-w-[60vw] truncate text-lg leading-tight font-bold">{meta.name}</h1>
    {#if others}<p class="text-xs text-white/70">{t('Trailer')}</p>{:else if video.episode}<p
        class="max-w-[60vw] truncate text-xs text-white/70"
      >
        {episodeTag(video)}{video.name ? ` · ${video.name}` : ''}
      </p>{/if}
  </div>
</div>

{#if player.buffering || changing}
  <span class="loading loading-spinner pointer-events-none absolute top-1/2 left-1/2 size-12 -translate-1/2"></span>
{/if}

<div
  class="absolute inset-x-6 bottom-6 mx-auto flex max-w-7xl items-center gap-3 transition-opacity duration-250 narrow:inset-x-3 narrow:bottom-3 narrow:gap-2 {shown
    ? ''
    : 'pointer-events-none opacity-0'}"
>
  <button
    id="toggle"
    bind:this={playButton}
    data-first
    class="icon surface size-20 narrow:size-14"
    aria-label={player.paused ? t('Play') : t('Pause')}
    title={t('Play or pause (Space)')}
    onclick={toggle}
  >
    {#if player.paused}<Play class="translate-x-[6%] fill-current" />{:else}<Pause class="fill-current" />{/if}
  </button>
  <div class="surface min-w-0 flex-1 rounded-3xl px-5 pt-2 pb-2.5 narrow:px-4">
    <Slider
      id="timeline"
      bind:el={timeline}
      value={pos}
      max={player.dur || 1}
      {parts}
      label={t('Position')}
      text={clock}
      tip={(v: number) => [clock(v), partName(parts.find((p) => v >= p.from && v <= p.to))].filter(Boolean).join(' · ')}
      onchange={seekTo}
    />
    <div class="lrud-container flex items-center gap-1" data-block-exit="left right">
      <div class="flex gap-1 narrow:hidden">
        {@render icon('rewind', RotateCcw, t('Back 10 s (←)'), () => seekTo(pos - 10))}
        {@render icon('forward', RotateCw, t('Forward 10 s (→)'), () => seekTo(pos + 10))}
      </div>
      <p class="mr-auto ml-2 truncate narrow:ml-0 text-sm font-medium tabular-nums">
        {clock(pos)} <span class="text-white/55 max-[560px]:hidden">/ {clock(player.dur)}</span>{#if player.dur}<span
            class="ml-3 text-white/55 max-[660px]:hidden">{t('Ends at {time}', { time: endsAt })}</span
          >{/if}
      </p>
      {#if named.length}
        <button
          id="open-chapters"
          class="chapter"
          title={t('Chapters')}
          aria-expanded={panel === 'chapters'}
          onclick={() => openPanel('chapters')}
          ><ListVideo class="size-4 shrink-0" /><span class="truncate narrow:hidden">{partName(part) || t('Chapters')}</span></button
        >
      {/if}
      {#if next}{@render icon('next', SkipForward, t('Next episode'), playNext)}{/if}
      {#if !window.android}
        <div class="max-[480px]:hidden">
          {@render icon('mute', muted ? VolumeX : Volume2, muted ? t('Sound on (M)') : t('Sound off (M)'), mute)}
        </div>
        <Slider
          id="volume"
          skip
          class="mr-2 w-24 narrow:hidden!"
          value={muted ? 0 : app.prefs.volume}
          max={100}
          step={5}
          label={t('Volume (+ and −)')}
          tip={(v) => `${v}%`}
          onchange={setVolume}
        />
      {/if}
      {@render icon('open-sub', Captions, t('Subtitles (C)'), () => openPanel('sub'), panel === 'sub')}
      {@render icon('open-audio', AudioLines, t('Audio language'), () => openPanel('audio'), panel === 'audio')}
      {@render icon('open-image', Proportions, t('Picture format'), () => openPanel('image'), panel === 'image')}
      {#if !window.android}{@render icon('fullscreen', ownFullscreen ? Minimize : Maximize, t('Full screen (F)'), fullscreen)}{/if}
    </div>
  </div>
</div>

{#if notice}
  <p
    class="surface pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 rounded-full px-5 py-2 text-sm font-semibold"
    role="status"
    transition:fade={{ duration: 120 }}
  >
    {notice}
  </p>
{/if}

{#if !panel && (countdown !== null || segment || undo !== null)}
  <div class="absolute right-6 bottom-34 flex gap-2 narrow:right-3" transition:fade={{ duration: 200 }}>
    {#if countdown !== null}
      <button id="cancel-next" class="pill surface" onclick={stopCountdown}>{t('Cancel')}</button>
      <button id="skip" bind:this={skipButton} class="pill surface" onclick={playNext}
        ><SkipForward class="size-5" />{t('Next episode in {seconds}', { seconds: countdown })}</button
      >
    {:else if segment}
      <button id="skip" bind:this={skipButton} class="pill surface" onclick={skip}><SkipForward class="size-5" />{skipLabel}</button>
    {:else}
      <button id="undo" class="pill surface" onclick={() => undo !== null && seekTo(undo)}
        ><Undo2 class="size-5" />{t('Back to {time}', { time: clock(undo ?? 0) })}</button
      >
    {/if}
  </div>
{/if}

{#if panel}
  <div
    data-modal
    role="menu"
    aria-label={{ sub: t('Subtitles'), audio: t('Audio language'), image: t('Picture format'), chapters: t('Chapters') }[panel]}
    class="surface absolute right-6 bottom-34 flex max-h-[min(30rem,100vh-11rem)] w-80 flex-col rounded-3xl p-2 narrow:right-3"
    transition:fade={{ duration: 150 }}
  >
    <div class="scroller min-h-0 flex-1 rounded-2xl" data-block-exit="left right">
      {#if panel === 'image'}
        {#each IMAGE as [value, label] (value)}{@render choice(label, aspect === value, () => {
            aspect = value
            send('aspect', value)
          })}{/each}
      {:else if panel === 'chapters'}
        {#each named as c (c.from)}{@render choice(
            partName(c),
            partName(c) === partName(part) && c.from <= pos,
            () => {
              seekTo(c.from)
              closePanel()
            },
            clock(c.from),
          )}{/each}
      {:else}
        {#if panel === 'sub'}{@render choice(t('Off'), subsOff, noSubs)}{/if}
        {#each languages as g (g.code)}
          {const on = $derived(g.index >= 0 && !(panel === 'sub' && subsOff))}
          {@render choice(
            g.name,
            on,
            () => {
              if (!on) choose(g, 0)
            },
            g.items.length > 1 ? g.items.length : '',
          )}
          {#if on && g.items.length > 1}
            <div class="flex items-center gap-1 pr-1 pl-4 text-xs text-white/70">
              <span class="min-w-0 flex-1"
                ><span class="block font-semibold">{t('Version {n} of {total}', { n: g.index + 1, total: g.items.length })}</span><span
                  class="block truncate opacity-70">{g.items[g.index].detail}</span
                ></span
              >
              <button id="variant-prev" class="icon size-9" aria-label={t('Previous version')} onclick={() => choose(g, g.index - 1)}
                ><ChevronLeft /></button
              >
              <button id="variant-next" class="icon size-9" aria-label={t('Next version')} onclick={() => choose(g, g.index + 1)}
                ><ChevronRight /></button
              >
            </div>
          {/if}
        {:else}
          {#if panel === 'audio'}<p class="p-4 text-sm text-white/60">{t('Only one audio track.')}</p>{/if}
        {/each}
      {/if}
    </div>
    {#if panel === 'sub' && !subsOff}
      <div class="mt-1 border-t border-white/15 px-4 pt-3 pb-1 text-xs font-medium text-white/80">
        <p class="flex justify-between"><span>{t('Size')}</span><span>{Math.round((app.prefs.subsize ?? 1) * 100)} %</span></p>
        <Slider
          id="subsize"
          value={app.prefs.subsize ?? 1}
          min={0.5}
          max={2}
          step={0.1}
          label={t('Subtitle size')}
          onchange={(v) => {
            setPref('subsize', v)
            send('subsize', v)
          }}
        />
        {#if !window.android}
          <p class="flex justify-between"><span>{t('Delay')}</span><span>{delay > 0 ? '+' : ''}{delay.toFixed(1)} s</span></p>
          <Slider
            id="subdelay"
            value={delay}
            min={-5}
            max={5}
            step={0.1}
            label={t('Subtitle delay')}
            onchange={(v) => {
              delay = v
              send('subdelay', v)
            }}
          />
        {/if}
      </div>
    {/if}
  </div>
{/if}
