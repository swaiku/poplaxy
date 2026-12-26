<script lang="ts">
  // Smoke that drifts slowly behind a radio, in the colors of the station.
  import { fade } from 'svelte/transition'
  import type { Station } from '$lib/types'
  import { hueOf } from '$lib/utils/radio'

  const FALLING = 2500 // ms
  let { station }: { station: Station } = $props()
  const hue = $derived(hueOf(station.name))

  const SIZE = 240 // px: stretched over the screen, it only gets softer, and costs nothing to move
  /** Drawn once: as a background, some browsers would compute the noise again on every frame. */
  const smoke = (seed: number, hue: number) => (canvas: HTMLCanvasElement) => {
    const picture = new Image()
    picture.onload = () => canvas.getContext('2d')?.drawImage(picture, 0, 0, SIZE, SIZE)
    picture.src = `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 480 480"><defs>
        <radialGradient id="g"><stop offset=".3" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <mask id="m"><rect width="480" height="480" fill="url(#g)"/></mask>
        <filter id="f" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".007 .012" numOctaves="5" seed="${seed}"/>
        <feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 2.6 0 0 0 -1.05" result="s"/>
        <feFlood flood-color="hsl(${hue},45%,58%)"/><feComposite in2="s" operator="in"/></filter></defs>
        <g mask="url(#m)"><rect width="480" height="480" filter="url(#f)"/></g></svg>`,
    )}`
  }
</script>

<div class="pointer-events-none absolute inset-0 overflow-hidden opacity-45" transition:fade={{ duration: FALLING }}>
  <canvas class="smoke" width={SIZE} height={SIZE} {@attach smoke(3, hue)}></canvas>
  <canvas class="smoke" width={SIZE} height={SIZE} {@attach smoke(11, (hue + 50) % 360)}></canvas>
</div>
