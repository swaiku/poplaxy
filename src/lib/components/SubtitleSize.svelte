<script lang="ts">
  import { t } from '$lib/i18n'
  import { send } from '$lib/player/engine.svelte'
  import { app, setPref } from '$lib/state/app.svelte'
  import Slider from './Slider.svelte'
  let { id, class: heading = '' }: { id: string; class?: string } = $props()
  const size = $derived(app.prefs.subsize ?? 1)

  function resize(value: number) {
    setPref('subsize', value)
    send('subsize', value)
  }
</script>

<p class="flex justify-between {heading}"><span>{t('Size')}</span><span>{Math.round(size * 100)} %</span></p>
<Slider {id} value={size} min={0.5} max={2} step={0.1} label={t('Subtitle size')} onchange={resize} />
