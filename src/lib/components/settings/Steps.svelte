<script lang="ts">
  // Slider with its value. The track is cut at each step, unless there are too many.
  import Slider from '$lib/components/Slider.svelte'
  interface Props {
    id: string
    label: string
    hint?: string
    value: number
    min: number
    max: number
    step: number
    text: (value: number) => string
    onchange: (value: number) => void
    onrelease?: () => void
  }
  let { id, label, hint, value, min, max, step, text, onchange, onrelease }: Props = $props()
  const MOST_CUTS = 12
  const count = $derived((max - min) / step)
  const parts = $derived(
    count > MOST_CUTS
      ? undefined
      : Array.from({ length: count }, (_, i) => ({ from: min + i * step, to: min + (i + 1) * step, type: '' as const, title: '' })),
  )
</script>

<!-- On one line; in a narrow window, the slider goes below.
     The whole line counts for the arrows of a remote: they would miss the slider, which is only at its end. -->
<div class="lrud-container" data-lrud-consider-container-distance data-lrud-overlap-threshold="0">
  <div class="flex items-center gap-x-4 px-3 py-2 narrow:flex-wrap phone:flex-wrap">
    <div class="flex-1">
      <p class="font-semibold">{label}</p>
      {#if hint}<p class="text-sm text-faint">{hint}</p>{/if}
    </div>
    <div class="w-44 narrow:order-last narrow:w-full phone:order-last phone:w-full">
      <Slider {id} {value} {min} {max} {step} {parts} {label} {text} {onchange} {onrelease} pickup />
    </div>
    <span class="w-14 text-right font-semibold tabular-nums">{text(value)}</span>
  </div>
</div>
