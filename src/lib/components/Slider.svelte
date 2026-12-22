<script lang="ts">
  import type { TimelinePart } from '$lib/types'
  // The only slider of the app: playback, volume, settings.
  interface Props {
    value: number
    min?: number
    max?: number
    step?: number
    /** Cuts the track (chapters, intro, credits). */
    parts?: TimelinePart[]
    label: string
    /** Value read aloud. */
    text?: (value: number) => string
    /** Text of the bubble under the mouse. */
    tip?: (value: number) => string
    /** Mouse only: the arrows pass over it instead of getting stuck. */
    skip?: boolean
    onchange: (value: number) => void
    oncancel?: () => void
    el?: HTMLElement
    id: string
    class?: string
  }
  let {
    value,
    min = 0,
    max = 1,
    step = 1,
    parts,
    label,
    text,
    skip = false,
    onchange,
    oncancel,
    tip,
    el = $bindable(),
    id,
    class: extra = '',
  }: Props = $props()
  let hover = $state<number | null>(null) // value under the mouse
  let from: number | null = null // value when the drag started, given back by Escape

  const span = $derived(max - min || 1)
  const pieces = $derived<TimelinePart[]>(parts ?? [{ from: min, to: max, type: '', title: '' }])
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  const at = (e: PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    return clamp(min + Math.round((((e.clientX - r.left) / r.width) * span) / step) * step)
  }
  const fill = (p: TimelinePart) => Math.min(100, Math.max(0, ((value - p.from) / (p.to - p.from || 1)) * 100))

  function down(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (e.button) return
    e.currentTarget.setPointerCapture(e.pointerId)
    from = value
    onchange(at(e))
  }
  function move(e: PointerEvent) {
    hover = at(e)
    if (from !== null) onchange(hover)
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape' && from !== null) {
      onchange(from)
      oncancel?.()
      from = null
    } else if (skip) return
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') onchange(clamp(value + (e.key === 'ArrowLeft' ? -step : step)))
    else return
    e.preventDefault()
    e.stopPropagation()
  }
</script>

<div
  bind:this={el}
  {id}
  role="slider"
  tabindex={skip ? -1 : 0}
  aria-label={label}
  aria-valuemin={min}
  aria-valuemax={max}
  aria-valuenow={value}
  aria-valuetext={text?.(value)}
  class="slider {extra}"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={() => (from = null)}
  onpointercancel={() => (from = null)}
  onpointerleave={() => (hover = null)}
  onkeydown={key}
>
  <div class="slider-track">
    {#each pieces as p (p.from)}
      <span class="slider-part {p.type}" style="flex-grow:{p.to - p.from}"><i style="transform:scaleX({fill(p) / 100})"></i></span>
    {/each}
  </div>
  <span class="slider-knob" style="left:{((value - min) / span) * 100}%"></span>
  {#if tip && hover !== null}
    <span class="slider-tip" style="left:clamp(2.5rem, {((hover - min) / span) * 100}%, 100% - 2.5rem)">{tip(hover)}</span>
  {/if}
</div>
