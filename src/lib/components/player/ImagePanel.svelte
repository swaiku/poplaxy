<script lang="ts">
  import { t } from '$lib/i18n'
  import { send } from '$lib/player/engine.svelte'
  import Choice from './Choice.svelte'
  import Panel from './Panel.svelte'

  let { aspect = $bindable() }: { aspect: string } = $props()

  const FORMATS = [
    ['fit', t('Original')],
    ['fill', t('Fill the screen')],
    ['stretch', t('Stretch')],
    ['16:9', '16:9'],
    ['4:3', '4:3'],
    ['2.39:1', t('Cinema 2.39:1')],
  ]
</script>

<Panel label={t('Picture format')}>
  {#each FORMATS as [value, label] (value)}<Choice
      {label}
      checked={aspect === value}
      onclick={() => {
        aspect = value
        send('aspect', value)
      }}
    />{/each}
</Panel>
