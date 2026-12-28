<script lang="ts">
  // A radio is listened to for hours without touching anything: the screen shows some smoke on its page,
  // and the pictures of some titles on the others. Nothing stays in the same place for long, which would mark an OLED screen.
  import { fade } from 'svelte/transition'
  import { windowAction } from '$lib/platform'
  import { app } from '$lib/state/app.svelte'
  import { pictured } from '$lib/state/catalog'
  import { radio } from '$lib/state/listening.svelte'
  import { mouseTracker } from '$lib/utils/remote'
  import { timer } from '$lib/utils/timer'
  import Slides from './Slides.svelte'
  import Smoke from './Smoke.svelte'
  import StationLogo from './StationLogo.svelte'

  // ms
  const ALONE = 60_000 // without a key nor the mouse
  const MOVES = 45_000
  const FALLING = 2500
  const WAKING = 300
  const SPREAD = 26 // % of the screen, around the middle

  const station = $derived(radio.station!)
  const onPage = $derived(app.stack.at(-1)!.page === 'listen')
  let place = $state({ x: 0, y: 0 })

  const alone = timer()
  const wait = () => alone.start(() => (radio.asleep = radio.on), ALONE)
  $effect(() => {
    if (radio.on && !radio.asleep && !radio.small) wait()
    return alone.clear
  })
  $effect(() => {
    if (!radio.asleep) return
    document.documentElement.classList.add('idle', 'asleep')
    windowAction('idle') // window buttons
    const moving = setInterval(() => {
      const random = () => (Math.random() * 2 - 1) * SPREAD
      place = { x: random(), y: random() }
    }, MOVES)
    return () => {
      clearInterval(moving)
      document.documentElement.classList.remove('idle', 'asleep')
      windowAction('awake')
    }
  })

  function touched() {
    if (radio.asleep) radio.asleep = false
    else if (radio.on) wait()
  }
  // The first press only brings the page back. The media keys work in the dark.
  function key(e: KeyboardEvent) {
    if (e.key.startsWith('Media')) return
    if (radio.asleep) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    touched()
  }
  const moved = mouseTracker()
</script>

<svelte:window onkeydowncapture={key} onpointermove={(e) => moved(e) && touched()} onpointerdown={touched} onwheel={touched} />
<!-- The time spent hidden does not count: a phone would come back to a dark screen. -->
<svelte:document onvisibilitychange={touched} />

{#if radio.asleep}
  <div class="fixed inset-0 z-50 overflow-hidden bg-black" in:fade={{ duration: FALLING }} out:fade={{ duration: WAKING }}>
    {#if radio.on}
      {#await onPage ? [] : pictured() then titles}
        {#if titles.length}<Slides {titles} />{:else}
          <Smoke {station} />
          {#key place}
            <div
              class="absolute inset-0 grid place-items-center"
              style:translate="{place.x}% {place.y}%"
              in:fade={{ duration: FALLING, delay: FALLING }}
              out:fade={{ duration: FALLING }}
            >
              <!-- The smoke goes around it. -->
              <div
                class="flex w-160 flex-col items-center gap-4 bg-[radial-gradient(closest-side,#000_45%,transparent)] px-16 py-24 text-center"
              >
                <StationLogo {station} class="w-28 opacity-45" />
                <p class="line-clamp-2 text-lg font-semibold text-balance text-white/45">{radio.song || station.name}</p>
              </div>
            </div>
          {/key}
        {/if}
      {/await}
    {/if}
  </div>
{/if}
