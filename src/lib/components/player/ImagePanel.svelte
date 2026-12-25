<script lang="ts">
  import { t } from '$lib/i18n'
  import { send } from '$lib/player/engine.svelte'
  import Choice from './Choice.svelte'
  import Panel from './Panel.svelte'

  let { aspect = $bindable() }: { aspect: string } = $props()

  const FORMATS = [
    ['fit', t('Original')],
    ['fill', t('Fill the screen')],
  ]
  /** For badly encoded files: these force the proportions, and distort the others. */
  const CORRECTIONS = [
    ['stretch', t('Stretch')],
    ['16:9', '16:9'],
    ['4:3', '4:3'],
    ['2.39:1', t('Cinema 2.39:1')],
  ]
</script>

{#snippet choices(formats: string[][])}
  {#each formats as [value, label] (value)}<Choice
      {label}
      checked={aspect === value}
      onclick={() => {
        aspect = value
        send('aspect', value)
      }}
    />{/each}
{/snippet}

<Panel label={t('Picture format')}>
  {@render choices(FORMATS)}
  <p class="px-4 pt-3 pb-1 text-sm text-white/60">{t('Correct the proportions')}</p>
  {@render choices(CORRECTIONS)}
</Panel>
