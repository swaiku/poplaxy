<script lang="ts">
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import DiscordPreview from './DiscordPreview.svelte'
  import Knob from './Knob.svelte'
  import Service from './Service.svelte'
</script>

{#snippet state()}
  <button
    id="discord-toggle"
    role="switch"
    aria-checked={!!app.prefs.discord}
    aria-label={t('Show what I am doing on Discord')}
    class="plain -my-2 -mr-3 flex h-12 items-center rounded-field px-3 focus:bg-white/20"
    onclick={() => setPref('discord', !app.prefs.discord)}><Knob on={!!app.prefs.discord} /></button
  >
{/snippet}

<Service
  title="Discord"
  hint={t(
    'Your contacts see the title, the episode and the progress, the radio and its song, or that you are looking for a movie. Never for a guest.',
  )}
  {state}
>
  <DiscordPreview />
</Service>
