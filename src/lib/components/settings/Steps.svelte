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

<div>
  <div class="px-3 pt-2">
    <p class="flex justify-between font-semibold"><span>{label}</span><span class="tabular-nums">{text(value)}</span></p>
    {#if hint}<p class="text-sm text-white/60">{hint}</p>{/if}
    <Slider {id} {value} {min} {max} {step} {parts} {label} {text} {onchange} {onrelease} pickup />
  </div>
</div>
