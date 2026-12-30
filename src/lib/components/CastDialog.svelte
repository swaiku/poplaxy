<script lang="ts">
  // Picks the TV before the video.
  import { t } from '$lib/i18n'
  import { cast } from '$lib/player/cast.svelte'
  import CastList from './CastList.svelte'
  import Modal from './Modal.svelte'

  let { onclose }: { onclose: () => void } = $props()
</script>

<Modal label={t('Play on')} {onclose} class="max-w-sm p-2">
  <h2 class="px-4 py-2 text-sm font-bold">{t('Play on')}</h2>
  <CastList
    ontv={(tv) => cast.connect(tv, onclose)}
    onphone={() => {
      cast.end()
      onclose()
    }}
  />
</Modal>
