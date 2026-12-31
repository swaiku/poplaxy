<script lang="ts">
  import { Cast } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import type { EpisodeInfo, Meta, PageProps, Segment, Stream, Subtitle, TimelinePart, TrackId, Video } from '$lib/types'
  import { onMount, tick, untrack } from 'svelte'
  import { fade } from 'svelte/transition'
  import { FADE } from '$lib/utils/motion'
  import { app, setPref, toast } from '$lib/state/app.svelte'
  import { fetchCredits, fetchEpisodes, fetchSegments, fetchStreams, fetchSubtitles } from '$lib/state/catalog'
  import { radio } from '$lib/state/listening.svelte'
  import { back } from '$lib/state/navigation'
  import { saveProgress } from '$lib/state/playback'
  import { tellSimkl } from '$lib/state/simkl.svelte'
  import type { Tv } from '$lib/player/cast'
  import { cast } from '$lib/player/cast.svelte'
  import { player, send } from '$lib/player/engine.svelte'
  import { episodeTag } from '$lib/i18n/format'
  import { losesPlace, nextEpisode, renamed } from '$lib/utils/progress'
  import { createSeeker } from '$lib/player/seeker.svelte'
  import { followLanguages } from '$lib/player/languages.svelte'
  import { followDesktop } from '$lib/player/desktop.svelte'
  import { nowPlaying } from '$lib/player/media'
  import { gestures, sideOf } from '$lib/player/gestures'
  import { tellDiscord } from '$lib/player/discord.svelte'
  import { offerNext } from '$lib/player/next.svelte'
  import { GUEST } from '$lib/utils/profiles'
  import { clamp } from '$lib/utils/math'
  import { timer } from '$lib/utils/timer'
  import { mergeSegments, splitTimeline, withEndCredits } from '$lib/player/segments'
  import { pick, remember } from '$lib/player/streams'
  import AudioPanel from '$lib/components/player/AudioPanel.svelte'
  import Backdrop from '$lib/components/Backdrop.svelte'
  import CastList from '$lib/components/CastList.svelte'
  import Panel from '$lib/components/player/Panel.svelte'
  import ChaptersPanel from '$lib/components/player/ChaptersPanel.svelte'
  import Controls, { type PanelName } from '$lib/components/player/Controls.svelte'
  import ImagePanel from '$lib/components/player/ImagePanel.svelte'
  import NextCard from '$lib/components/player/NextCard.svelte'
  import Offers from '$lib/components/player/Offers.svelte'
  import SubtitlesPanel from '$lib/components/player/SubtitlesPanel.svelte'
  import { brightness, cinema, platform, setBrightness, toggleFullscreen, windowAction } from '$lib/platform'
  import { focus, mouseTracker } from '$lib/utils/remote'

  // Times in ms, except those in seconds of video.
  const CONTROLS_SHOWN = 3500
  const NOTICE_SHOWN = 1200
  const SAVE_EVERY = 15000
  const BIG_STEP = 30 // s, key held down
  const VOLUME_STEP = 5
  const TAP_AGAIN = 280 // time for a second tap
  const ONLY_FROM_START = 'This source only plays from the beginning, try another one'
  const props: PageProps['player'] = $props()
  const entry = app.stack.at(-1)!
  // Trailer: no resume, no next episode; when a link fails, the next one is tried.
  const others = untrack(() => props.trailers)?.slice(1)
  const meta = $state.snapshot(untrack(() => props.meta))
  let video = $state.raw<Video>($state.snapshot(untrack(() => props.video)))
  let stream = $state.raw<Stream>($state.snapshot(untrack(() => props.stream)))

  let online = $state.raw<Segment[]>([])
  let externals = $state.raw<Subtitle[]>([])
  let panel = $state<PanelName | ''>('')
  let chosen = $state<{ sub?: TrackId; audio?: TrackId }>({}) // tracks picked in the panels
  let aspect = $state('fit')
  let notice = $state('') // feedback of the keyboard shortcuts
  let ownFullscreen = $state(false)
  let awake = $state(true)
  let muted = $state(false)
  let playButton = $state<HTMLElement>()
  let timeline = $state<HTMLElement>()
  let skipButton = $state<HTMLElement>()

  const seeker = createSeeker()
  const pos = $derived(seeker.pos)
  const shown = $derived(!radio.small && (awake || player.paused || player.ended || !!panel || cast.on))
  const next = $derived(others ? undefined : nextEpisode(meta, video))
  // The addons mostly answer in English, and a title resumed from the home page did not go through its own page.
  let name = $state(meta.name)
  let infos = $state.raw<Record<string, EpisodeInfo>>({})
  const named = $derived(renamed(video, infos))
  const titled = $derived<Meta>({ ...meta, name, videos: meta.videos?.map((v) => renamed(v, infos)) })
  if (!others) fetchCredits(meta).then((found) => (name = found.name ?? name))
  $effect(() => {
    if (others) return
    for (const season of new Set([video.season, next?.season]))
      if (season) fetchEpisodes(meta, season).then((found) => (infos = { ...infos, ...found }))
  })
  const known = $derived(mergeSegments(player.chapters, online))
  const segments = $derived(next ? withEndCredits(known, player.dur, app.prefs.nextWait) : known)
  const credits = $derived(segments.find((s) => s.type === 'credits' && s.start > player.dur / 2)?.start)
  const segment = $derived(player.dur > 0 ? segments.find((s) => pos >= s.start && pos < (s.end ?? player.dur) - 1) : undefined)
  const SKIP = { intro: t('Skip the intro'), recap: t('Skip the recap'), credits: t('Skip the credits') }
  const offer = offerNext({ hasNext: () => !!next, credits: () => credits, pos: () => pos, onnext: () => playNext() })
  const skipLabel = $derived(!offer.active && segment ? SKIP[segment.type] : undefined)
  if (!others) {
    tellDiscord(
      () => titled,
      () => named,
    )
    tellSimkl(() => video)
  }
  const parts = $derived(splitTimeline(player.dur, player.chapters, segments, video.episode ? 'Episode' : 'Movie'))
  const NAMES = { intro: 'Intro', recap: 'Recap', credits: 'Credits', '': '' }
  const partName = (p?: TimelinePart) => (p ? t(p.title || NAMES[p.type]) : '')

  /* --- Loading --- */

  const follower = followLanguages(() => externals)
  let share: number | undefined // paused on another device: how far, until the duration is known
  function start(from?: number) {
    const v = video
    const saved = app.progress.find((e) => e.video.id === v.id)
    share = from === undefined && saved?.percent ? saved.pos / saved.dur : undefined
    follower.reset()
    chosen = {}
    aspect = 'fit'
    seeker.reset()
    offer.reset()
    online = []
    externals = []
    if (platform.engineOptions) {
      send('surround', app.prefs.surround)
      send('hwdec', app.prefs.hwdec)
    }
    send('load', {
      url: stream.url ?? '',
      title: meta.name,
      start: from ?? (saved?.percent ? 0 : saved?.pos) ?? 0,
      headers: stream.behaviorHints?.proxyHeaders?.request ?? {},
      volume: app.prefs.volume,
    })
    send('substyle', $state.snapshot(app.prefs.subStyle))
    if (others) return
    fetchSubtitles(meta.type, v.id, stream).then((s) => v === video && (externals = s))
  }

  $effect(() => {
    if (!player.seekable && untrack(() => app.progress.some((e) => e.video.id === video.id && e.pos))) toast(t(ONLY_FROM_START))
  })

  // The marks depend on the duration, known once the video is open.
  let marked: Video | undefined
  $effect(() => {
    if (others || !(player.dur > 0) || marked === video) return
    const v = (marked = video)
    fetchSegments(meta, v, player.dur).then((s) => v === video && (online = s))
  })

  $effect(() => {
    if (!(player.dur > 0) || share === undefined) return
    send('seek', share * player.dur)
    share = undefined
  })

  const store = () =>
    !others &&
    share === undefined &&
    player.pos > 0 &&
    player.dur > 0 &&
    !losesPlace(app.progress, { video, pos: player.pos, dur: player.dur }, player.seekable) &&
    saveProgress({ meta: titled, video: named, pos: player.pos, dur: player.dur, credits, source: remember(stream) })

  // The app may be closed right after.
  $effect(() => void (player.paused && untrack(store)))

  let changing = $state(false)
  let closed = false
  async function playNext() {
    if (!next || changing) return
    changing = true
    const target = next
    const { streams } = await fetchStreams(meta.type, target.id)
    changing = false
    const following = pick(streams, remember(stream))
    if (!following) {
      offer.decline()
      toast(t('No source for the next episode'))
      if (player.ended) leave()
      return
    }
    store()
    stream = following
    video = target
    start()
  }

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
    if (player.ended) untrack(() => (next && app.prefs.autoNext && !offer.declined ? playNext() : leave()))
  })
  const leave = () => {
    panel = ''
    if (app.stack.at(-1) === entry) back()
  }

  /* --- On a TV --- */

  let away = cast.on
  function playOn(tv: Tv) {
    if (changing || (cast.on && cast.name === tv.name)) return closePanel()
    cast.connect(tv, () => {
      closePanel()
      restart()
    })
  }
  function playHere() {
    closePanel()
    cast.end()
    if (away) restart()
  }
  /** Goes on from the same place, on another screen. It asks for the source again: the link may only work where it was asked from. */
  async function restart() {
    const at = pos || undefined
    store()
    send('stop', null)
    away = cast.on
    changing = true
    const { streams } = others ? { streams: [] } : await fetchStreams(meta.type, video.id)
    changing = false
    if (closed) return
    stream = (streams.length && pick(streams, remember(stream))) || stream
    if (cast.on) cast.use()
    start(at)
  }
  $effect(() => {
    if (cast.over) untrack(leave)
  })
  // On its side, the keyboard of a phone leaves no room for the code of a TV.
  const typing = $derived(panel === 'cast' && cast.typing)
  $effect(() => void cinema(!typing))

  /* --- Controls --- */

  const moved = mouseTracker()
  const sleeping = timer()
  function wake() {
    awake = true
    sleeping.start(() => (awake = false), CONTROLS_SHOWN)
  }
  /** A mouse shows the controls by moving; a finger has to press the video for them. */
  function press(e: MouseEvent) {
    if (panel) closePanel()
    else if (platform.touch) tap(sideOf(e.clientX, innerWidth))
    else toggle()
  }
  // Two taps on a side jump, each one after that jumps again. The controls wait to know which it is.
  const tapping = timer()
  let last = { side: 0, at: 0 }
  function tap(side: number) {
    const again = side && side === last.side && performance.now() - last.at < TAP_AGAIN
    last = { side, at: performance.now() }
    tapping.clear()
    if (!again) return side ? tapping.start(showOrHide, TAP_AGAIN) : showOrHide()
    seekTo(pos + side * app.prefs.step)
    tell(`${side > 0 ? '+' : '−'}${app.prefs.step} s`)
  }
  const showOrHide = () => (shown ? (awake = false) : wake())
  const touching = gestures({
    brightness,
    onbrightness: (level) => {
      setBrightness(level)
      tell(t('Brightness {level}%', { level: Math.round(level * 100) }))
    },
    onpinch: (value) => {
      aspect = value
      send('aspect', value)
      tell(value === 'fill' ? t('Fill the screen') : t('Original'))
    },
  })
  const toggle = () => {
    wake()
    player.paused = !player.paused
    send('pause', player.paused)
  }
  function seekTo(to: number) {
    if (!player.dur) return
    if (!player.seekable) return toast(t(ONLY_FROM_START))
    offer.restart(to)
    wake()
    seeker.seekTo(to)
  }
  function skip() {
    if (!segment) return
    if (segment.end == null) {
      player.pos = segment.start + 1
      return leave()
    }
    seekTo(segment.end)
  }
  const line = $derived(others ? t('Trailer') : video.episode ? [episodeTag(named), named.name].filter(Boolean).join(' · ') : '')
  const there = $derived(
    cast.on ? { pos: player.pos, dur: player.dur, paused: player.paused || player.ended, buffering: player.buffering } : undefined,
  )
  followDesktop(() => ({ ...nowPlaying(titled, line, !!next, app.profile === GUEST), away: there }), {
    play: () => player.paused && toggle(),
    pause: () => !player.paused && toggle(),
    toggle,
    stop: () => leave(),
    next: () => playNext(),
    seek: seekTo,
    step: (by) => seekTo(pos + by),
    rewind: () => seekTo(pos - app.prefs.step),
    forward: () => seekTo(pos + app.prefs.step),
  })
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
    if (!platform.fullscreen) return
    ownFullscreen = toggleFullscreen(ownFullscreen) ?? ownFullscreen
  }
  const hidingNotice = timer()
  function tell(message: string) {
    notice = message
    hidingNotice.start(() => (notice = ''), NOTICE_SHOWN)
  }
  function wheel(e: WheelEvent) {
    if (!panel) louder(-Math.sign(e.deltaY) * VOLUME_STEP)
  }
  function louder(step: number) {
    if (!platform.volume) return
    setVolume(clamp(app.prefs.volume + step, 0, 100))
    tell(t('Volume {volume}%', { volume: app.prefs.volume }))
  }

  async function openPanel(kind: PanelName) {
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
    const from = document.getElementById(`open-${panel}`)
    panel = ''
    wake()
    tick().then(() => from?.focus())
  }
  function ignore() {
    offer.decline()
    wake()
  }
  // Going back first undoes the last thing opened, and only leaves the movie in the end.
  entry.onback = () => {
    if (panel) closePanel()
    else if (ownFullscreen) fullscreen()
    else return false
    return true
  }

  function key(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement) return // the code of a TV
    const stop = () => {
      e.preventDefault()
      e.stopPropagation()
    }
    const shortcuts: Record<string, () => void> = {
      '+': () => louder(VOLUME_STEP),
      '-': () => louder(-VOLUME_STEP),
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
      MediaFastForward: () => seekTo(pos + BIG_STEP),
      MediaRewind: () => seekTo(pos - BIG_STEP),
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
    // The remote moves between the buttons on offer without the controls.
    const onOffer = !!document.activeElement?.closest('[data-offer]')
    if (hidden && onOffer && (side || e.key === 'Enter')) return
    wake()
    if (side && (hidden || document.activeElement === timeline)) {
      stop()
      timeline?.focus()
      const { step, fineStep } = app.prefs
      const jump = e.shiftKey ? fineStep : e.repeat ? BIG_STEP : step
      seekTo(pos + side * jump)
      if (hidden) tell(side > 0 ? `+${jump} s · →` : `−${jump} s · ←`)
    } else if (hidden && e.key === 'Enter' && document.activeElement !== skipButton) {
      stop()
      playButton?.focus()
      toggle()
    } else if (hidden && e.key !== 'Enter') {
      stop()
      playButton?.focus()
    }
  }

  // The "Skip" button takes the focus as soon as the controls are hidden, to answer a simple OK.
  $effect(() => {
    if (skipButton && !shown) skipButton.focus()
  })
  $effect(() => {
    document.documentElement.classList.toggle('idle', !shown)
    windowAction(shown ? 'awake' : 'idle') // window buttons
    send('lift', shown) // the subtitles move above the controls
  })

  onMount(() => {
    document.documentElement.classList.add('playing')
    radio.close() // there is a single engine
    if (cast.on) cast.use()
    start(props.start)
    wake()
    const saver = setInterval(store, SAVE_EVERY)
    return () => {
      closed = true
      clearInterval(saver)
      seeker.reset()
      sleeping.clear()
      tapping.clear()
      if (!player.error) store()
      send('stop', null)
      cast.leave()
      windowAction('awake')
      cinema(false)
      if (ownFullscreen) fullscreen()
      document.documentElement.classList.remove('playing', 'idle')
    }
  })
</script>

<!-- Browser: Escape leaves full screen without telling the page any other way. -->
<svelte:document
  onfullscreenchange={() => (ownFullscreen = !!document.fullscreenElement)}
  onvisibilitychange={() => app.prefs.pauseHidden && platform.pointer && document.hidden && !cast.on && !player.paused && toggle()}
/>
<svelte:window onkeydowncapture={key} onpagehide={store} onpointermove={(e) => moved(e) && wake()} />

{#if cast.on}
  <Backdrop src={meta.background} tints />
  <!-- Above the wheel that tells it is loading. -->
  <p class="absolute inset-x-0 bottom-[calc(50%+2.5rem)] px-(--gutter) text-center text-lg font-semibold" role="status">
    {t('Playing on {name}', { name: cast.name })}
  </p>
{/if}

<!-- The video is behind this transparent page. A click next to an open panel closes it, without touching playback. -->
<button
  tabindex="-1"
  data-surface
  {@attach platform.touch && touching}
  class="absolute inset-0 cursor-[inherit] touch:touch-none"
  aria-label={platform.touch ? t('Show or hide the controls') : t('Play or pause')}
  onclick={press}
  ondblclick={fullscreen}
  onwheel={wheel}
></button>

<div class="pointer-events-none absolute inset-0 transition-opacity duration-250 {shown ? '' : 'opacity-0'}">
  <div class="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-black/60 to-transparent"></div>
  <div class="absolute top-5 left-21 flex h-11 flex-col justify-center narrow:left-18">
    <h1 class="max-w-[60vw] truncate text-lg leading-tight font-bold">{name}</h1>
    {#if line}<p class="max-w-[60vw] truncate text-xs text-soft">{line}</p>{/if}
  </div>
</div>

{#if platform.castTo}
  <button
    id="open-cast"
    class="icon surface absolute top-5 right-6 transition-opacity duration-250 {cast.on ? 'text-accent' : ''} {shown &&
    (!panel || panel === 'cast')
      ? ''
      : 'pointer-events-none opacity-0'}"
    aria-label={t('Play on a TV')}
    aria-expanded={panel === 'cast'}
    onclick={() => openPanel('cast')}><Cast /></button
  >
{/if}

{#if player.buffering || changing}
  <span class="loading loading-spinner pointer-events-none absolute top-1/2 left-1/2 size-12 -translate-1/2"></span>
{/if}

<Controls
  {shown}
  {pos}
  {parts}
  {partName}
  {panel}
  {muted}
  fullscreen={ownFullscreen}
  bind:playButton
  bind:timeline
  ontoggle={toggle}
  onseek={seekTo}
  onpanel={openPanel}
  onnext={next && playNext}
  onvolume={setVolume}
  onmute={mute}
  onfullscreen={fullscreen}
/>

{#if notice}
  <p
    class="surface pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 rounded-field px-5 py-2 text-sm font-semibold"
    role="status"
    transition:fade={{ duration: FADE.quick }}
  >
    {notice}
  </p>
{/if}

{#if !panel}
  {#if next && offer.left !== null && !offer.declined && !changing && !player.ended}
    <NextCard
      meta={titled}
      {next}
      left={app.prefs.autoNext ? offer.left : null}
      low={!shown}
      bind:watchButton={skipButton}
      onignore={ignore}
      onwatch={playNext}
    />
  {:else}
    <Offers {skipLabel} undo={seeker.undo} low={!shown} bind:skipButton onskip={skip} onundo={seekTo} />
  {/if}
{/if}

{#if panel === 'cast'}
  <Panel label={t('Play on')} place="absolute top-20 right-6"><CastList ontv={playOn} onphone={playHere} /></Panel>
{:else if panel === 'sub'}
  <SubtitlesPanel {externals} bind:chosen={chosen.sub} onlanguage={follower.chooseSubtitles} />
{:else if panel === 'audio'}
  <AudioPanel bind:chosen={chosen.audio} onlanguage={follower.chooseAudio} />
{:else if panel === 'image'}
  <ImagePanel bind:aspect />
{:else if panel === 'chapters'}
  <ChaptersPanel
    {parts}
    {pos}
    {partName}
    onchoose={(from) => {
      seekTo(from)
      closePanel()
    }}
  />
{/if}
