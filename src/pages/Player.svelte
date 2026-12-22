<script>
  import { onMount, tick, untrack } from 'svelte'
  import { fade } from 'svelte/transition'
  import { Play, Pause, RotateCcw, RotateCw, SkipForward, Captions, AudioLines, Proportions, Maximize, Minimize, Volume2, VolumeX, Check, ChevronLeft, ChevronRight, Undo2, ListVideo } from '@lucide/svelte'
  import { app, back, fetchSegments, fetchStreams, fetchSubtitles, saveProgress, setPref, toast } from '../lib/store.svelte.js'
  import { player, send, langCode, langName } from '../lib/player.svelte.js'
  import { nextEpisode } from '../lib/progress.js'
  import { mergeSegments, splitTimeline } from '../lib/segments.js'
  import { pick, remember } from '../lib/streams.js'
  import Slider from '../Slider.svelte'
  import { focus, mouseTracker } from '../lib/remote.js'

  const props = $props()
  const entry = app.stack.at(-1)
  const meta = $state.snapshot(untrack(() => props.meta))
  let video = $state.raw($state.snapshot(untrack(() => props.video)))
  let stream = $state.raw($state.snapshot(untrack(() => props.stream)))

  let online = $state.raw([])
  let externals = $state.raw([])
  let panel = $state('') // '', 'sub', 'audio', 'image' ou 'chapters'
  let chosen = $state({}) // choix fait dans une fenêtre, affiché sans attendre le moteur
  let aspect = $state('fit')
  let delay = $state(0)
  let undo = $state(null) // position d'avant un grand saut, proposée quelques secondes
  let countdown = $state(null)
  let notice = $state('') // retour des raccourcis clavier
  let ownFullscreen = $state(false)
  let awake = $state(true)
  let pending = $state(null) // position visée pendant qu'on avance ou recule
  let now = $state(Date.now())
  let muted = $state(false)
  let timeline, playButton, skipButton = $state()

  const pos = $derived(pending ?? player.pos)
  const shown = $derived(awake || player.paused || player.ended || !!panel)
  const next = $derived(nextEpisode(meta, video))
  const segments = $derived.by(() => {
    const known = mergeSegments(player.chapters, online)
    // Série sans repère de générique : on propose la suite dans les 30 dernières secondes.
    if (next && player.dur > 120 && !known.some((s) => s.type === 'credits')) known.push({ type: 'credits', start: player.dur - 30, end: null })
    return known
  })
  const credits = $derived(segments.find((s) => s.type === 'credits' && s.start > player.dur / 2)?.start)
  const segment = $derived(player.dur > 0 && segments.find((s) => pos >= s.start && pos < (s.end ?? player.dur) - 1))
  const skipLabel = $derived(segment && (segment.type === 'credits' ? (next ? 'Épisode suivant' : 'Passer le générique') : segment.type === 'recap' ? 'Passer le résumé' : "Passer l'intro"))
  const parts = $derived(splitTimeline(player.dur, player.chapters, segments))
  const NAMES = { intro: 'Intro', recap: 'Résumé', credits: 'Générique' }
  const partName = (p) => p?.title || NAMES[p?.type] || ''
  const part = $derived(parts.findLast((p) => pos >= p.from) ?? parts[0])
  const named = $derived(parts.filter((p, i) => partName(p) && partName(p) !== partName(parts[i - 1])))
  const endsAt = $derived(new Date(now + (player.dur - pos) * 1000).toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' }))
  const clock = (s) => {
    const t = Math.max(0, Math.floor(s))
    const mm = String(Math.floor(t / 60) % 60).padStart(2, '0')
    return `${t >= 3600 ? Math.floor(t / 3600) + ':' : ''}${mm}:${String(t % 60).padStart(2, '0')}`
  }

  /* --- Chargement --- */

  let tracksDone = false
  function start(from) {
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
      url: stream.url,
      title: meta.name,
      start: from ?? app.progress.find((e) => e.video.id === v.id)?.pos ?? 0,
      headers: stream.behaviorHints?.proxyHeaders?.request ?? {},
      volume: app.prefs.volume,
    })
    send('subsize', app.prefs.subsize ?? 1)
    fetchSegments(meta, v).then((s) => v === video && (online = s))
    fetchSubtitles(meta.type, v.id, stream).then((s) => v === video && (externals = s))
  }

  const store = () => player.pos > 0 && player.dur > 0 && saveProgress({ meta, video, pos: player.pos, dur: player.dur, credits, source: remember(stream) })

  let changing = false
  async function playNext() {
    stopCountdown()
    if (!next || changing) return
    changing = true
    const target = next
    const { streams } = await fetchStreams(meta.type, target.id)
    changing = false
    if (!streams.length) return toast("Aucune source pour l'épisode suivant")
    store()
    stream = pick(streams, remember(stream))
    video = target
    start()
  }

  // Langues mémorisées : piste du fichier d'abord, puis sous-titre d'une extension.
  $effect(() => {
    if (tracksDone || !player.tracks.length) return
    const { sub, audio } = app.prefs
    const find = (type, lang) => player.tracks.find((t) => t.type === type && langCode(t.lang) === lang)
    const a = audio && find('audio', audio)
    const s = sub && find('sub', sub)
    const ext = !s && sub && externals.find((x) => langCode(x.lang) === sub)
    if (sub && sub !== 'no' && !s && !ext) return // les extensions n'ont pas encore répondu
    tracksDone = true
    if (a && !a.selected) send('audio', a.id)
    if (sub === 'no') send('sub', null)
    else if (s && !s.selected) send('sub', s.id)
    else if (ext) send('addsub', { url: ext.url, lang: ext.lang })
  })

  $effect(() => {
    if (!player.error) return
    toast(`Lecture impossible : ${player.error}`)
    untrack(leave)
  })
  $effect(() => {
    if (player.ended) untrack(() => (next ? startCountdown() : leave()))
  })
  let counter
  function startCountdown() {
    if (countdown !== null) return
    countdown = 8
    counter = setInterval(() => --countdown <= 0 && playNext(), 1000)
  }
  function stopCountdown() {
    clearInterval(counter)
    countdown = null
  }
  const leave = () => {
    panel = ''
    if (app.stack.at(-1) === entry) back()
  }

  /* --- Commandes --- */

  const moved = mouseTracker()
  let sleepTimer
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
  let seekTimer, undoTimer, origin
  function seekTo(target) {
    if (!player.dur) return
    wake()
    stopCountdown()
    if (pending === null) origin = player.pos
    pending = Math.min(Math.max(0, target), player.dur - 1)
    clearTimeout(seekTimer)
    // Une seule recherche quand la touche est relâchée, pas une par appui.
    seekTimer = setTimeout(() => {
      send('seek', pending)
      player.pos = pending
      undo = Math.abs(pending - origin) > 45 ? origin : null
      pending = null
      clearTimeout(undoTimer)
      undoTimer = setTimeout(() => (undo = null), 7000)
    }, 250)
  }
  function skip() {
    if (segment.type === 'credits' && next) return playNext()
    if (segment.end == null) {
      player.pos = segment.start + 1
      return leave()
    }
    seekTo(segment.end)
  }
  function setVolume(v) {
    muted = false
    setPref('volume', v)
    send('volume', v)
  }
  function mute() {
    muted = !muted
    send('volume', muted ? 0 : app.prefs.volume)
  }
  function fullscreen() {
    ownFullscreen = !ownFullscreen
    window.linux?.window('fullscreen')
  }
  let noticeTimer
  function tell(message) {
    notice = message
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => (notice = ''), 1200)
  }
  function wheel(e) {
    if (!window.linux || panel) return
    setVolume(Math.min(100, Math.max(0, app.prefs.volume - Math.sign(e.deltaY) * 5)))
    tell(`Volume ${app.prefs.volume} %`)
  }

  async function openPanel(kind) {
    if (panel === kind) return closePanel()
    panel = kind
    await tick()
    focus(document.querySelector('[data-modal] [aria-checked="true"]') ?? document.querySelector('[data-modal] button, [data-modal] [role=slider]'), true)
  }
  function closePanel() {
    if (!panel) return false
    const from = document.getElementById(`open-${panel}`)
    panel = ''
    wake()
    tick().then(() => from?.focus())
    return true
  }
  // Retour annule d'abord la dernière chose ouverte, et ne quitte le film qu'en dernier.
  entry.onback = () => {
    if (countdown !== null) return stopCountdown(), true
    if (closePanel()) return true
    if (ownFullscreen) return fullscreen(), true
    return false
  }

  const IMAGE = [['fit', 'Original'], ['fill', 'Remplir l\'écran'], ['stretch', 'Étirer'], ['16:9', '16:9'], ['4:3', '4:3'], ['2.39:1', 'Cinéma 2.39:1']]

  // Une ligne par langue ; les versions d'une même langue se parcourent avec les flèches.
  const languages = $derived.by(() => {
    if (panel !== 'sub' && panel !== 'audio') return []
    const kind = panel
    const own = player.tracks.filter((t) => t.type === kind && !t.external).map((t) => ({ key: t.id, lang: t.lang, detail: t.title || 'Dans le fichier', pick: () => send(kind, t.id) }))
    const others = kind === 'sub' ? externals.map((s) => ({ key: s.url, lang: s.lang, detail: s.subtitleFileName ?? 'OpenSubtitles', pick: () => send('addsub', { url: s.url, lang: s.lang }) })) : []
    const current = player.tracks.find((t) => t.type === kind && t.selected)
    const selected = chosen[kind] ?? (current ? current.external || current.id : 'no')
    const map = new Map()
    for (const o of [...own, ...others]) {
      const code = langCode(o.lang) || o.lang
      if (!map.has(code)) map.set(code, { code, name: langName(o.lang), items: [] })
      map.get(code).items.push(o)
    }
    const order = (g) => (g.items.some((o) => own.includes(o)) ? -1 : ['fr', 'en'].indexOf(g.code) >>> 0) // absent : -1 devient très grand, donc à la fin
    return [...map.values()].map((g) => ({ ...g, index: g.items.findIndex((o) => o.key === selected) })).sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
  })
  const subsOff = $derived(chosen.sub === 'no' || (!chosen.sub && !player.tracks.some((t) => t.type === 'sub' && t.selected)))
  function choose(group, i) {
    const o = group.items[(i + group.items.length) % group.items.length]
    chosen[panel] = o.key
    setPref(panel, group.code || null)
    o.pick()
  }
  function noSubs() {
    chosen.sub = 'no'
    setPref('sub', 'no')
    send('sub', null)
  }

  /* --- Verre : le moteur natif floute et déforme la vidéo sous chaque élément marqué data-glass --- */

  let size = $state([0, 0])
  function syncGlass() {
    const list = [...document.querySelectorAll('[data-glass]')]
      .filter((el) => !el.closest('[inert]') && (shown || !el.classList.contains('chrome'))) // inert : en train de disparaître
      .map((el) => {
      const r = el.getBoundingClientRect()
      const radius = getComputedStyle(el).borderTopLeftRadius
      return { x: r.x, y: r.y, w: r.width, h: r.height, r: Math.min(radius.endsWith('%') ? Infinity : parseFloat(radius), r.width / 2, r.height / 2) }
    })
    send('glass', list)
  }
  $effect(() => {
    void [shown, panel, segment, undo, countdown, notice, next, size, languages]
    if (window.linux) tick().then(syncGlass)
  })

  function key(e) {
    const stop = () => {
      e.preventDefault()
      e.stopPropagation()
    }
    const quick = { ' ': toggle, k: toggle, c: () => openPanel('sub'), MediaPlayPause: toggle, MediaPlay: toggle, MediaPause: toggle, f: fullscreen, m: () => { mute(); tell(muted ? 'Son coupé · M' : 'Son rétabli · M') }, MediaFastForward: () => seekTo(pos + 30), MediaRewind: () => seekTo(pos - 30) }[e.key]
    if (quick) {
      stop()
      if (!e.repeat) quick()
      return
    }
    if (panel || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) return
    const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    const hidden = !shown
    wake()
    if (side && (hidden || document.activeElement === timeline)) {
      stop()
      timeline.focus()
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

  // Le bouton « Passer » prend le focus dès que les commandes sont cachées, pour répondre à un simple OK.
  $effect(() => {
    if (skipButton && !shown) skipButton.focus()
  })
  $effect(() => {
    document.documentElement.classList.toggle('idle', !shown)
    window.linux?.window(shown ? 'awake' : 'idle') // boutons de fenêtre
    send('lift', shown) // les sous-titres remontent au-dessus des commandes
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
      send('stop')
      window.linux?.window('awake')
      if (ownFullscreen) window.linux?.window('fullscreen')
      document.documentElement.classList.remove('playing', 'idle')
    }
  })
</script>

<svelte:window onkeydowncapture={key} onpointermove={(e) => moved(e) && wake()} onresize={() => (size = [innerWidth, innerHeight])} />

{#snippet icon(id, Icon, label, onclick, open)}
  <button {id} class="icon" aria-label={label} title={label} aria-expanded={open} {onclick}><Icon /></button>
{/snippet}
{#snippet choice(label, checked, onclick, more)}
  <button role="menuitemradio" id="choice-{label}" aria-checked={checked} class="choice" {onclick}><span class="first-letter:uppercase block">{label}</span>{#if checked}<Check class="size-4" />{:else if more}<span class="text-xs opacity-50">{more}</span>{/if}</button>
{/snippet}

<!-- La vidéo est derrière cette page transparente. Un clic à côté d'une fenêtre ouverte la ferme, sans toucher à la lecture. -->
<button tabindex="-1" data-surface class="absolute inset-0 cursor-[inherit]" aria-label="Lecture ou pause" onclick={() => panel ? closePanel() : toggle()} ondblclick={fullscreen} onwheel={wheel}></button>

<div class="pointer-events-none absolute inset-0 transition-opacity duration-250 {shown ? '' : 'opacity-0'}">
  <div class="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-black/60 to-transparent"></div>
  <div class="absolute top-3 flex h-11 flex-col justify-center {window.android ? 'left-(--gutter)' : 'left-18'}">
    <h1 class="max-w-[60vw] truncate text-lg leading-tight font-bold">{meta.name}</h1>
    {#if video.episode}<p class="max-w-[60vw] truncate text-xs text-white/70">S{video.season} É{video.episode}{video.name ? ` · ${video.name}` : ''}</p>{/if}
  </div>
</div>

{#if player.buffering || changing}
  <span class="loading loading-spinner pointer-events-none absolute top-1/2 left-1/2 size-12 -translate-1/2"></span>
{/if}

<div class="absolute inset-x-6 bottom-6 mx-auto flex max-w-7xl items-center gap-3 transition-opacity duration-250 narrow:inset-x-3 narrow:bottom-3 narrow:gap-2 {shown ? '' : 'pointer-events-none opacity-0'}">
<button id="toggle" bind:this={playButton} data-first class="icon glass size-20 narrow:size-14" data-glass={shown || undefined} aria-label={player.paused ? 'Lire' : 'Pause'} title="Lecture ou pause (Espace)" onclick={toggle}>
  {#if player.paused}<Play class="translate-x-[6%] fill-current" />{:else}<Pause class="fill-current" />{/if}
</button>
<div class="glass min-w-0 flex-1 rounded-3xl px-5 pt-2 pb-2.5 narrow:px-4" data-glass={shown || undefined}>
  <Slider id="timeline" bind:el={timeline} value={pos} max={player.dur || 1} {parts} label="Position" text={clock} tip={(v) => [clock(v), partName(parts.find((p) => v >= p.from && v <= p.to))].filter(Boolean).join(' · ')} onchange={seekTo} />
  <div class="flex items-center gap-1" data-block-exit="left right">
    <div class="flex gap-1 narrow:hidden">
      {@render icon('rewind', RotateCcw, 'Reculer de 10 s (←)', () => seekTo(pos - 10))}
      {@render icon('forward', RotateCw, 'Avancer de 10 s (→)', () => seekTo(pos + 10))}
    </div>
    <p class="mr-auto ml-2 truncate narrow:ml-0 text-sm font-medium tabular-nums">{clock(pos)} <span class="text-white/55 max-[560px]:hidden">/ {clock(player.dur)}</span>{#if player.dur}<span class="ml-3 text-white/55 max-[660px]:hidden">Fin à {endsAt}</span>{/if}</p>
    {#if named.length}
      <button id="open-chapters" class="chapter" title="Chapitres" aria-expanded={panel === 'chapters'} onclick={() => openPanel('chapters')}><ListVideo class="size-4 shrink-0" /><span class="truncate narrow:hidden">{partName(part) || 'Chapitres'}</span></button>
    {/if}
    {#if next}{@render icon('next', SkipForward, 'Épisode suivant', playNext)}{/if}
    {#if window.linux}
      <div class="max-[480px]:hidden">{@render icon('mute', muted ? VolumeX : Volume2, muted ? 'Rétablir le son (M)' : 'Couper le son (M)', mute)}</div>
      <Slider id="volume" class="mr-2 w-24 narrow:hidden!" value={muted ? 0 : app.prefs.volume} max={100} step={5} label="Volume" tip={(v) => `${v} %`} onchange={setVolume} />
    {/if}
    {@render icon('open-sub', Captions, 'Sous-titres (C)', () => openPanel('sub'), panel === 'sub')}
    {@render icon('open-audio', AudioLines, 'Langue audio', () => openPanel('audio'), panel === 'audio')}
    {@render icon('open-image', Proportions, "Format de l'image", () => openPanel('image'), panel === 'image')}
    {#if window.linux}{@render icon('fullscreen', ownFullscreen ? Minimize : Maximize, 'Plein écran (F)', fullscreen)}{/if}
  </div>
</div>
</div>

{#if notice}
  <p class="glass pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 rounded-full px-5 py-2 text-sm font-semibold" data-glass role="status" transition:fade={{ duration: 120 }}>{notice}</p>
{/if}

{#if !panel && (countdown !== null || segment || undo !== null)}
  <div class="absolute right-6 bottom-34 flex gap-2 narrow:right-3" transition:fade={{ duration: 200 }}>
    {#if countdown !== null}
      <button id="cancel-next" class="pill glass" data-glass onclick={stopCountdown}>Annuler</button>
      <button id="skip" bind:this={skipButton} class="pill glass" data-glass onclick={playNext}><SkipForward class="size-5" />Épisode suivant dans {countdown}</button>
    {:else if segment}
      <button id="skip" bind:this={skipButton} class="pill glass" data-glass onclick={skip}><SkipForward class="size-5" />{skipLabel}</button>
    {:else}
      <button id="undo" class="pill glass" data-glass onclick={() => seekTo(undo)}><Undo2 class="size-5" />Revenir à {clock(undo)}</button>
    {/if}
  </div>
{/if}

{#if panel}
  <div data-modal data-glass role="menu" aria-label={{ sub: 'Sous-titres', audio: 'Langue audio', image: "Format de l'image", chapters: 'Chapitres' }[panel]} class="glass absolute right-6 bottom-34 flex max-h-[min(30rem,100vh-11rem)] w-80 flex-col rounded-3xl p-2 narrow:right-3" transition:fade={{ duration: 150 }}>
    <div class="scroller min-h-0 flex-1 rounded-2xl" data-block-exit="left right">
      {#if panel === 'image'}
        {#each IMAGE as [value, label] (value)}{@render choice(label, aspect === value, () => { aspect = value; send('aspect', value) })}{/each}
      {:else if panel === 'chapters'}
        {#each named as c (c.from)}{@render choice(partName(c), partName(c) === partName(part) && c.from <= pos, () => { seekTo(c.from); closePanel() }, clock(c.from))}{/each}
      {:else}
        {#if panel === 'sub'}{@render choice('Désactivés', subsOff, noSubs)}{/if}
        {#each languages as g (g.code)}
          {@const on = g.index >= 0 && !(panel === 'sub' && subsOff)}
          {@render choice(g.name, on, () => on || choose(g, 0), g.items.length > 1 ? g.items.length : '')}
          {#if on && g.items.length > 1}
            <div class="flex items-center gap-1 pr-1 pl-4 text-xs text-white/70">
              <span class="min-w-0 flex-1"><span class="block font-semibold">Version {g.index + 1} sur {g.items.length}</span><span class="block truncate opacity-70">{g.items[g.index].detail}</span></span>
              <button id="variant-prev" class="icon size-9" aria-label="Version précédente" onclick={() => choose(g, g.index - 1)}><ChevronLeft /></button>
              <button id="variant-next" class="icon size-9" aria-label="Version suivante" onclick={() => choose(g, g.index + 1)}><ChevronRight /></button>
            </div>
          {/if}
        {:else}
          {#if panel === 'audio'}<p class="p-4 text-sm text-white/60">Une seule piste audio.</p>{/if}
        {/each}
      {/if}
    </div>
    {#if panel === 'sub' && !subsOff}
      <div class="mt-1 border-t border-white/15 px-4 pt-3 pb-1 text-xs font-medium text-white/80">
        <p class="flex justify-between"><span>Taille</span><span>{Math.round((app.prefs.subsize ?? 1) * 100)} %</span></p>
        <Slider id="subsize" value={app.prefs.subsize ?? 1} min={0.5} max={2} step={0.1} label="Taille des sous-titres" onchange={(v) => { setPref('subsize', v); send('subsize', v) }} />
        {#if window.linux}
          <p class="flex justify-between"><span>Décalage</span><span>{delay > 0 ? '+' : ''}{delay.toFixed(1)} s</span></p>
          <Slider id="subdelay" value={delay} min={-5} max={5} step={0.1} label="Décalage des sous-titres" onchange={(v) => { delay = v; send('subdelay', v) }} />
        {/if}
      </div>
    {/if}
  </div>
{/if}
