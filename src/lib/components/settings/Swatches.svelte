<script module lang="ts">
  import { t } from '$lib/i18n'
  const COLORS = [
    ['#ffffff', t('White')],
    ['#d9d9d9', t('Gray')],
    ['#ffe14d', t('Yellow')],
    ['#8df58d', t('Green')],
    ['#7fe3ff', t('Cyan')],
    ['#e5383b', t('Red')],
    ['#1f3a8a', t('Blue')],
    ['#000000', t('Black')],
  ]
</script>

<script lang="ts">
  import { Check } from '@lucide/svelte'
  let { id, label, value, onchange }: { id: string; label: string; value: string; onchange: (color: string) => void } = $props()
</script>

<div role="group" aria-label={label}>
  <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2">
    <p class="font-semibold">{label}</p>
    <div class="flex flex-wrap gap-2.5">
      {#each COLORS as [color, name] (color)}
        <button
          id="{id}-{color.slice(1)}"
          class="grid size-8 cursor-pointer place-items-center rounded-full border border-white/30 outline-offset-3 focus:outline-3 focus:outline-white phone:size-12"
          style="background:{color}"
          aria-label={name}
          aria-pressed={value === color}
          onclick={() => onchange(color)}
          >{#if value === color}<Check class="size-4 text-white mix-blend-difference" />{/if}</button
        >
      {/each}
    </div>
  </div>
</div>
