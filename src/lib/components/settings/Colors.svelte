<script lang="ts">
  // Color of the app, each shown on a small screen.
  import { Check } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import { COLORS, tintStyle } from '$lib/utils/tint'
  import type { AppColor } from '$lib/types'

  const choices: { id: AppColor; label: string }[] = [
    { id: 'night', label: t('Midnight blue') },
    { id: 'black', label: t('Black') },
    { id: 'graphite', label: t('Graphite') },
    { id: 'velvet', label: t('Velvet') },
  ]
</script>

<div class="lrud-container" data-block-exit="right">
  <p id="color-label" class="px-3 pt-2 font-semibold">{t('Color of the app')}</p>
  <div role="radiogroup" aria-labelledby="color-label" class="grid grid-cols-4 gap-2 px-2 py-2 narrow:grid-cols-2 phone:grid-cols-2">
    {#each choices as { id, label } (id)}
      {const on = $derived((app.prefs.color ?? 'night') === id)}
      {const color = COLORS[id]}
      <button
        id="color-{id}"
        role="radio"
        aria-checked={on}
        class="tile relative cursor-pointer rounded-field border-2 p-1 pb-2 text-center text-sm font-semibold {on
          ? 'border-accent'
          : 'border-transparent text-soft'}"
        onclick={() => setPref('color', id === 'night' ? undefined : id)}
      >
        <span
          class="mb-2 flex aspect-video w-full flex-col justify-end gap-[8%] overflow-hidden rounded-lg border border-white/15 bg-base-100 px-[10%] {color
            ? 'tinted'
            : 'untinted'}"
          style={color && tintStyle(color)}
          aria-hidden="true"
        >
          <span class="h-[9%] w-[45%] rounded-full bg-white/80"></span>
          <span class="flex h-[42%] gap-[6%]">
            {#each { length: 4 }, i (i)}<span class="flex-1 rounded-t-sm bg-base-300"></span>{/each}
          </span>
        </span>
        {label}
        {#if on}<span class="absolute -top-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-accent text-accent-content"
            ><Check class="size-3.5 stroke-3" /></span
          >{/if}
      </button>
    {/each}
  </div>
</div>
