<script lang="ts">
  // The radio being played, in the menu. It says what it plays once selected.
  import { t } from '$lib/i18n'
  import { radio } from '$lib/state/listening.svelte'
  import { push } from '$lib/state/navigation'
  import RadioPill from './RadioPill.svelte'
</script>

<button id="nav-listen" class="now" aria-label="{t('Open the radio')}, {radio.station?.name}" onclick={() => push('listen', {})}>
  <RadioPill />
</button>
