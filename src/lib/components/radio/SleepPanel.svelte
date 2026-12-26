<script lang="ts">
  import Choice from '$lib/components/player/Choice.svelte'
  import Panel from '$lib/components/player/Panel.svelte'
  import { t } from '$lib/i18n'
  import { radio } from '$lib/state/listening.svelte'

  const CHOICES = [0, 15, 30, 45, 60, 90, 120] // minutes
</script>

<Panel label={t('Sleep timer')}>
  {#each CHOICES as minutes (minutes)}
    <Choice
      label={minutes ? t('{minutes} min', { minutes }) : t('No timer')}
      checked={radio.sleepFor === minutes}
      onclick={() => (radio.sleepFor = minutes)}
    />
  {/each}
</Panel>
