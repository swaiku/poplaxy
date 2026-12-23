<script module lang="ts">
  import { phone } from '$lib/platform'

  // Once per launch: changing the language reloads the page.
  const PLAYED = 'intro'
  export const wanted = !phone && !sessionStorage.getItem(PLAYED) && !matchMedia('(prefers-reduced-motion: reduce)').matches
  sessionStorage.setItem(PLAYED, 'done')
</script>

<script lang="ts">
  // The logo comes together over the app, which loads meanwhile: the popcorn pops, the galaxy unwinds, the letters come out of it.
  import logo from '../../assets/logo.svg?raw'
  import mark from '../../assets/mark.svg?raw'
  import { chime } from '$lib/state/navigation'
  import { onMount } from 'svelte'
  /** `onshown`: the logo is complete, and stays still long enough for the app to be drawn below. */
  let { onshown, onend }: { onshown: () => void; onend: () => void } = $props()

  // One copy per moving part, with the others hidden: each is a layer the graphics chip moves alone.
  // What turns comes from the mark, no larger than the galaxy: turning the whole width of the logo is too much for a TV.
  const PARTS = { first: logo, rest: logo, arms: mark, corn: mark }

  // Starts once the app has been set up, or the first images would be skipped while the sound plays.
  let ready = $state(false)
  onMount(() => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        ready = true
        chime('intro')
      }),
    )
  })

  // The first press only skips: what is below is not visible yet.
  function skip(e: Event) {
    e.preventDefault()
    e.stopImmediatePropagation()
    onend()
  }
</script>

<svelte:window onkeydowncapture={skip} />

<div
  class="{ready ? 'intro' : ''} fixed inset-0 z-60 flex items-center justify-center overflow-hidden bg-base-100"
  aria-hidden="true"
  onpointerdown={onend}
  onanimationend={(e) => e.target === e.currentTarget && onend()}
>
  <div class="logo relative shrink-0">
    {#each Object.entries(PARTS) as [part, svg] (part)}
      <div class="{part} {ready ? '' : 'invisible'}" onanimationend={part === 'rest' ? onshown : undefined}>{@html svg}</div>
    {/each}
  </div>
</div>

<style>
  .intro {
    animation: out 300ms ease-in 1850ms forwards;
  }
  /* Until the letters come, the galaxy (the "o", at 23.7% of the logo) is alone in the middle of the screen, larger. */
  .logo {
    --big: 2.2;
    width: calc(min(70vw, 38rem) * var(--big));
    scale: calc(1 / var(--big));
    aspect-ratio: 1056.84 / 190.4;
    will-change: scale, translate;
  }
  .intro .logo {
    animation: settle 550ms cubic-bezier(0.6, 0, 0.15, 1) 850ms backwards;
  }
  /* Drawn at the size of the lone galaxy, then shrunk: enlarged instead, it would be blurry. */
  .logo > div {
    position: absolute;
    inset: 0;
    will-change: transform, scale, rotate, opacity;
  }
  .logo :global(svg) {
    display: block;
    overflow: visible;
  }
  .first :global(svg > :not(path:nth-of-type(1))),
  .rest :global(svg > :not(path:nth-of-type(2))),
  .arms :global(svg > path),
  .arms :global(g > :not(:first-child)),
  .corn :global(svg > path),
  .corn :global(g > :first-child) {
    display: none;
  }
  /* They turn together, and the popcorn carries its margin (6.5 units a side): the arms always follow its outline. */
  .logo > :is(.arms, .corn) {
    inset: 50.8% auto auto 23.7%;
    width: 16.94%;
    aspect-ratio: 1;
    margin: -8.47%;
  }
  .intro .corn {
    animation:
      pop 450ms cubic-bezier(0.3, 1.9, 0.5, 1) 100ms backwards,
      spin 1050ms cubic-bezier(0.15, 0.7, 0.2, 1) 100ms backwards;
  }
  .corn :global(g > :nth-child(2)) {
    stroke: var(--color-base-100);
    stroke-width: 13;
    paint-order: stroke;
  }
  .intro .arms {
    animation:
      unwind 900ms cubic-bezier(0.15, 0.7, 0.2, 1) 250ms backwards,
      spin 1050ms cubic-bezier(0.15, 0.7, 0.2, 1) 100ms backwards;
  }
  .intro .first {
    --from: 12%;
    animation: letters 450ms cubic-bezier(0.2, 0.8, 0.2, 1) 1120ms backwards;
  }
  .intro .rest {
    --from: -12%;
    animation: letters 450ms cubic-bezier(0.2, 0.8, 0.2, 1) 1120ms backwards;
  }
  @keyframes pop {
    from {
      scale: 0;
    }
  }
  @keyframes unwind {
    from {
      opacity: 0;
      scale: 0.15;
    }
    40% {
      opacity: 1;
    }
  }
  @keyframes spin {
    from {
      rotate: -400deg;
    }
  }
  @keyframes letters {
    from {
      opacity: 0;
      transform: translateX(var(--from));
    }
  }
  @keyframes settle {
    from {
      scale: 1;
      translate: 26.3%;
    }
  }
  @keyframes out {
    to {
      opacity: 0;
    }
  }
</style>
