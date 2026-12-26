<script lang="ts">
  // The pictures of some titles, one after the other over the whole screen, while a radio plays.
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import type { Meta } from '$lib/types'
  import RadioPill from './RadioPill.svelte'

  const EACH = 12_000 // ms
  const FADING = 1500 // ms
  const SHIFT = 3 // rem: the radio moves a little each time, which spares an OLED screen

  let { titles }: { titles: Meta[] } = $props()
  let shown = $state.raw<Meta>()
  let shift = $state({ x: 0, y: 0 })

  async function loads(src?: string) {
    if (!src) return false
    const picture = new Image()
    picture.src = src
    return picture.decode().then(
      () => true,
      () => false,
    )
  }

  onMount(() => {
    let at = 0
    let next: ReturnType<typeof setTimeout>
    let left = false
    async function show() {
      const meta = titles[at++ % titles.length]
      // Only once ready. One that is missing gives its turn to the following one, without hurry: they may all be.
      const [ready, logo] = await Promise.all([loads(meta.background), loads(meta.logo)])
      if (left) return
      if (ready) {
        shown = logo ? meta : { ...meta, logo: undefined }
        shift = { x: Math.random() * SHIFT, y: Math.random() * SHIFT }
      }
      next = setTimeout(show, ready ? EACH : 1000)
    }
    show()
    return () => {
      left = true
      clearTimeout(next)
    }
  })
</script>

{#each shown ? [shown] : [] as meta (meta.id)}
  <div class="absolute inset-0" transition:fade={{ duration: FADING }}>
    <img src={meta.background} alt="" class="size-full object-cover" />
    <div class="absolute inset-0 bg-linear-to-t from-black/80 via-transparent to-black/40"></div>
    {#if meta.logo}
      <img
        src={meta.logo}
        alt={meta.name}
        class="absolute bottom-10 left-(--gutter) h-28 max-w-[min(30rem,60%)] object-contain object-left-bottom opacity-90"
      />
    {:else}
      <p class="absolute bottom-10 left-(--gutter) max-w-[60%] truncate text-2xl font-bold text-white/80">{meta.name}</p>
    {/if}
  </div>
{/each}
<!-- Where the menu has it. -->
<div class="now now-open absolute! top-6 right-6" style:translate="{-shift.x}rem {shift.y}rem"><RadioPill /></div>
