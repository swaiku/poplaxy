<script lang="ts">
  import { onDestroy } from 'svelte'
  import { closeFirst } from '$lib/state/navigation'
  import type { TimelinePart } from '$lib/types'
  import { clamp } from '$lib/utils/math'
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
    /** A lighter part up to there: what is already downloaded. */
    loaded?: number
    /** The arrows pass over it until OK picks it up. OK again keeps the value, going back restores it. */
    pickup?: boolean
    onchange: (value: number) => void
    /** The value is settled: pointer released, or key pressed. */
    onrelease?: () => void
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
    loaded,
    pickup = false,
    onchange,
    onrelease,
    oncancel,
    tip,
    el = $bindable(),
    id,
    class: extra = '',
  }: Props = $props()
  let hover = $state<number | null>(null) // value under the mouse
  let from: number | null = null // value when the drag started, given back by Escape

  let held = $state(false) // picked up with OK
  let forget: (() => void) | undefined // while it is held, going back drops it

  function hold() {
    const before = value
    held = true
    forget = closeFirst(() => {
      drop()
      onchange(before)
      onrelease?.()
      return true
    })
  }
  function drop() {
    held = false
    forget?.()
    forget = undefined
  }
  onDestroy(() => forget?.())

  const span = $derived(max - min || 1)
  const pieces = $derived<TimelinePart[]>(parts ?? [{ from: min, to: max, type: '', title: '' }])
  const at = (e: PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    return clamp(min + Math.round((((e.clientX - r.left) / r.width) * span) / step) * step, min, max)
  }
  const fill = (p: TimelinePart, to = value) => clamp((to - p.from) / (p.to - p.from || 1), 0, 1)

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
    else if (pickup && e.key === 'Enter') {
      if (!e.repeat) held ? drop() : hold()
    } else if (pickup && !held) return
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      onchange(clamp(value + (e.key === 'ArrowLeft' ? -step : step), min, max))
      onrelease?.()
    } else return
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
  class="slider {held ? 'held' : ''} {extra}"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={() => {
    if (from !== null) onrelease?.()
    from = null
  }}
  onpointercancel={() => (from = null)}
  onpointerleave={() => (hover = null)}
  onkeydown={key}
  onblur={drop}
>
  <div class="slider-track">
    {#each pieces as p (p.from)}
      <span class="slider-part {p.type}" style="flex-grow:{p.to - p.from}"
        >{#if loaded}<b style="transform:scaleX({fill(p, loaded)})"></b>{/if}<i style="transform:scaleX({fill(p)})"></i></span
      >
    {/each}
  </div>
  <span class="slider-knob" style="left:{((value - min) / span) * 100}%"></span>
  {#if tip && hover !== null}
    <span class="slider-tip" style="left:clamp(2.5rem, {((hover - min) / span) * 100}%, 100% - 2.5rem)">{tip(hover)}</span>
  {/if}
</div>
