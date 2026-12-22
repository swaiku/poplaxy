<script>
  // Curseur unique de l'app : lecture, volume, réglages. `parts` découpe la piste (chapitres, intro, générique).
  let { value, min = 0, max = 1, step = 1, parts, label, text, onchange, oncancel, tip, el = $bindable(), id, class: extra = '' } = $props()
  let hover = $state(null) // valeur sous la souris
  let from = null // valeur au début du glissement, rendue par Échap

  const span = $derived(max - min || 1)
  const pieces = $derived(parts ?? [{ from: min, to: max, type: '' }])
  const clamp = (v) => Math.min(max, Math.max(min, v))
  const at = (e) => {
    const r = el.getBoundingClientRect()
    return clamp(min + Math.round(((e.clientX - r.left) / r.width) * span / step) * step)
  }
  const fill = (p) => Math.min(100, Math.max(0, ((value - p.from) / (p.to - p.from || 1)) * 100))

  function down(e) {
    if (e.button) return
    el.setPointerCapture(e.pointerId)
    from = value
    onchange(at(e))
  }
  function move(e) {
    hover = at(e)
    if (from !== null) onchange(hover)
  }
  function key(e) {
    if (e.key === 'Escape' && from !== null) {
      onchange(from)
      oncancel?.()
      from = null
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') onchange(clamp(value + (e.key === 'ArrowLeft' ? -step : step)))
    else return
    e.preventDefault()
    e.stopPropagation()
  }
</script>

<div bind:this={el} {id} role="slider" tabindex="0" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text?.(value)} class="slider {extra}" onpointerdown={down} onpointermove={move} onpointerup={() => (from = null)} onpointercancel={() => (from = null)} onpointerleave={() => (hover = null)} onkeydown={key}>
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
