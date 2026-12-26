<script lang="ts">
  import { Volume2, VolumeX } from '@lucide/svelte'
  import Slider from '$lib/components/Slider.svelte'
  import { t } from '$lib/i18n'
  import { platform } from '$lib/platform'
  import { app } from '$lib/state/app.svelte'

  let { muted, onmute, onvolume }: { muted: boolean; onmute: () => void; onvolume: (volume: number) => void } = $props()
  const Icon = $derived(muted ? VolumeX : Volume2)
  const label = $derived(muted ? t('Sound on (M)') : t('Sound off (M)'))
</script>

{#if platform.volume}
  <div class="max-[480px]:hidden">
    <button id="mute" class="icon" aria-label={label} title={label} onclick={onmute}><Icon /></button>
  </div>
  <Slider
    id="volume"
    skip
    class="mr-2 w-24 narrow:hidden!"
    value={muted ? 0 : app.prefs.volume}
    max={100}
    step={5}
    label={t('Volume (+ and −)')}
    tip={(v) => `${v}%`}
    onchange={onvolume}
  />
{/if}
