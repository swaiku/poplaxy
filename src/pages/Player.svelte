<script lang="ts">
  import { t } from '$lib/i18n'
  import type { PageProps, Segment, Stream, Subtitle, TimelinePart, Video } from '$lib/types'
  import { onMount, tick, untrack } from 'svelte'
  import { fade } from 'svelte/transition'
  import { app, setPref, toast } from '$lib/state/app.svelte'
  import { fetchSegments, fetchStreams, fetchSubtitles } from '$lib/state/catalog'
  import { back } from '$lib/state/navigation'
  import { saveProgress } from '$lib/state/playback'
  import { player, send, langCode } from '$lib/player/engine.svelte'
  import { episodeTag } from '$lib/i18n/format'
  import { nextEpisode } from '$lib/utils/progress'
  import { createCountdown } from '$lib/player/countdown.svelte'
  import { createSeeker } from '$lib/player/seeker.svelte'
  import { audioToSelect } from '$lib/player/tracks'
  import { clamp } from '$lib/utils/math'
  import { timer } from '$lib/utils/timer'
  import { mergeSegments, splitTimeline, withEndCredits } from '$lib/player/segments'
  import { pick, remember } from '$lib/player/streams'
  import Choice from '$lib/components/player/Choice.svelte'
  import Controls, { namedParts, partAt, type PanelName } from '$lib/components/player/Controls.svelte'
  import Offers from '$lib/components/player/Offers.svelte'
  import Panel from '$lib/components/player/Panel.svelte'
  import TracksPanel, { type Chosen } from '$lib/components/player/TracksPanel.svelte'
  import { platform, toggleFullscreen, windowAction } from '$lib/platform'
  import { clock } from '$lib/utils/time'
  import { focus, mouseTracker } from '$lib/utils/remote'

  // Times in ms, except those in seconds of video.
  const CONTROLS_SHOWN = 3500
  const NOTICE_SHOWN = 1200
  const SAVE_EVERY = 15000
  const BEFORE_NEXT = 8 // s
  const STEP = 10 // s
  const BIG_STEP = 30 // s, key held down
  const VOLUME_STEP = 5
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
  let chosen = $state<Chosen>({})
  let aspect = $state('fit')
  let delay = $state(0)
  let notice = $state('') // feedback of the keyboard shortcuts
  let ownFullscreen = $state(false)
  let awake = $state(true)
  let muted = $state(false)
  let playButton = $state<HTMLElement>()
  let timeline = $state<HTMLElement>()
  let skipButton = $state<HTMLElement>()

  const seeker = createSeeker()
  const countdown = createCountdown(BEFORE_NEXT, () => playNext())
  const pos = $derived(seeker.pos)
  const shown = $derived(awake || player.paused || player.ended || !!panel)
  const next = $derived(others ? undefined : nextEpisode(meta, video))
  const known = $derived(mergeSegments(player.chapters, online))
  const segments = $derived(next ? withEndCredits(known, player.dur) : known)
  const credits = $derived(segments.find((s) => s.type === 'credits' && s.start > player.dur / 2)?.start)
  const segment = $derived(player.dur > 0 ? segments.find((s) => pos >= s.start && pos < (s.end ?? player.dur) - 1) : undefined)
  const SKIP = { intro: t('Skip the intro'), recap: t('Skip the recap'), credits: t('Skip the credits') }
  const skipLabel = $derived(segment?.type === 'credits' && next ? t('Next episode') : segment && SKIP[segment.type])
  const parts = $derived(splitTimeline(player.dur, player.chapters, segments, video.episode ? 'Episode' : 'Movie'))
  const NAMES = { intro: 'Intro', recap: 'Recap', credits: 'Credits', '': '' }
  const partName = (p?: TimelinePart) => (p ? t(p.title || NAMES[p.type]) : '')

  /* --- Loading --- */

  let tracksDone = false
  function start(from?: number) {
    const v = video
    tracksDone = false
    chosen = {}
    aspect = 'fit'
    delay = 0
    seeker.reset()
    countdown.stop()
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
    fetchSubtitles(meta.type, v.id, stream).then((s) => v === video && (externals = s))
  }

  // The marks depend on the duration, known once the video is open.
  let marked: Video | undefined
  $effect(() => {
    if (others || !(player.dur > 0) || marked === video) return
    const v = (marked = video)
    fetchSegments(meta, v, player.dur).then((s) => v === video && (online = s))
  })

  const store = () =>
    !others &&
    player.pos > 0 &&
    player.dur > 0 &&
    saveProgress({ meta, video, pos: player.pos, dur: player.dur, credits, source: remember(stream) })

  let changing = $state(false)
  async function playNext() {
    countdown.stop()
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
  const spoken = (lang: string) => langCode(lang) || lang
  let picked: string | null = null // language chosen during this playback: goes before the list, without changing it
  $effect(() => {
    const track = audioToSelect(player.tracks, picked ? [picked, ...app.prefs.audio] : app.prefs.audio, spoken)
    if (track) send('audio', track.id)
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
    if (player.ended) untrack(() => (next ? countdown.start() : leave()))
  })
  const leave = () => {
    panel = ''
    if (app.stack.at(-1) === entry) back()
  }

  /* --- Controls --- */

  const moved = mouseTracker()
  const sleeping = timer()
  function wake() {
    awake = true
    sleeping.start(() => (awake = false), CONTROLS_SHOWN)
  }
  const toggle = () => {
    wake()
    player.paused = !player.paused
    send('pause', player.paused)
  }
  function seekTo(to: number) {
    if (!player.dur) return
    wake()
    countdown.stop()
    seeker.seekTo(to)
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
  // Going back first undoes the last thing opened, and only leaves the movie in the end.
  entry.onback = () => {
    if (countdown.left !== null) countdown.stop()
    else if (panel) closePanel()
    else if (ownFullscreen) fullscreen()
    else return false
    return true
  }

  const IMAGE = [
    ['fit', t('Original')],
    ['fill', t('Fill the screen')],
    ['stretch', t('Stretch')],
    ['16:9', '16:9'],
    ['4:3', '4:3'],
    ['2.39:1', t('Cinema 2.39:1')],
  ]

  function rememberLanguage(code: string) {
    if (panel === 'audio') picked = code
    else setPref('sub', code || null)
  }

  function key(e: KeyboardEvent) {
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
    wake()
    if (side && (hidden || document.activeElement === timeline)) {
      stop()
      timeline?.focus()
      seekTo(pos + side * (e.repeat ? BIG_STEP : STEP))
      if (hidden) tell(side > 0 ? '+10 s · →' : '−10 s · ←')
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
    start(props.start)
    wake()
    const saver = setInterval(store, SAVE_EVERY)
    return () => {
      clearInterval(saver)
      countdown.stop()
      seeker.reset()
      sleeping.clear()
      if (!player.error) store()
      send('stop', null)
      windowAction('awake')
      if (ownFullscreen) fullscreen()
      document.documentElement.classList.remove('playing', 'idle')
    }
  })
</script>

<!-- Browser: Escape leaves full screen without telling the page any other way. -->
<svelte:document onfullscreenchange={() => (ownFullscreen = !!document.fullscreenElement)} />
<svelte:window onkeydowncapture={key} onpagehide={store} onpointermove={(e) => moved(e) && wake()} />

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
    class="surface pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 rounded-full px-5 py-2 text-sm font-semibold"
    role="status"
    transition:fade={{ duration: 120 }}
  >
    {notice}
  </p>
{/if}

{#if !panel}
  <Offers
    countdown={countdown.left}
    {skipLabel}
    undo={seeker.undo}
    bind:skipButton
    oncancel={countdown.stop}
    onnext={playNext}
    onskip={skip}
    onundo={seekTo}
  />
{/if}

{#if panel === 'sub' || panel === 'audio'}
  <TracksPanel kind={panel} {externals} bind:chosen bind:delay onlanguage={rememberLanguage} />
{:else if panel === 'image'}
  <Panel label={t('Picture format')}>
    {#each IMAGE as [value, label] (value)}<Choice
        {label}
        checked={aspect === value}
        onclick={() => {
          aspect = value
          send('aspect', value)
        }}
      />{/each}
  </Panel>
{:else if panel === 'chapters'}
  <Panel label={t('Chapters')}>
    {#each namedParts(parts, partName) as c (c.from)}<Choice
        label={partName(c)}
        checked={partName(c) === partName(partAt(parts, pos)) && c.from <= pos}
        more={clock(c.from)}
        onclick={() => {
          seekTo(c.from)
          closePanel()
        }}
      />{/each}
  </Panel>
{/if}
