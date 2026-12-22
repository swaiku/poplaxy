<script lang="ts">
  import Slider from '$lib/components/Slider.svelte'
  import { t } from '$lib/i18n'
  import { phone } from '$lib/platform'
  import { langName } from '$lib/player/engine.svelte'
  import { app, setPref } from '$lib/state/app.svelte'
  import { capitalized, LANGUAGES } from '$lib/utils/languages'
  import Option from './Option.svelte'

  // A language kept from the player may be missing from the list.
  const subs = $derived([...new Set([...LANGUAGES, ...(app.prefs.sub && app.prefs.sub !== 'no' ? [app.prefs.sub] : [])])])
</script>

<div>
  <h2 class="text-lg font-bold">{t('Language')}</h2>
  <p class="text-sm text-white/60">{t('Looked for in the file, then in the subtitle addons.')}</p>
</div>
{#if phone}
  <select
    id="sub-lang"
    class="select select-lg w-full"
    aria-label={t('Subtitle language')}
    value={app.prefs.sub ?? ''}
    onchange={(e) => setPref('sub', e.currentTarget.value || null)}
  >
    <option value="">{t('Automatic')}</option>
    <option value="no">{t('Off')}</option>
    {#each subs as l (l)}<option value={l}>{capitalized(l)}</option>{/each}
  </select>
{:else}
  <div class="flex flex-wrap gap-2">
    <Option id="sub-auto" label={t('Automatic')} on={!app.prefs.sub} onclick={() => setPref('sub', null)} />
    <Option id="sub-no" label={t('Off')} on={app.prefs.sub === 'no'} onclick={() => setPref('sub', 'no')} />
    {#each subs as l (l)}
      <Option id={`sub-${l}`} label={langName(l)} on={app.prefs.sub === l} onclick={() => setPref('sub', l)} />
    {/each}
  </div>
{/if}
<div>
  <h2 class="flex justify-between text-lg font-bold">
    <span>{t('Size')}</span><span>{Math.round((app.prefs.subsize ?? 1) * 100)} %</span>
  </h2>
  <Slider
    id="settings-subsize"
    value={app.prefs.subsize ?? 1}
    min={0.5}
    max={2}
    step={0.1}
    label={t('Subtitle size')}
    onchange={(v) => setPref('subsize', v)}
  />
  <!-- 5.33% of the picture height: the normal size of Media3 and mpv. -->
  <p
    class="mt-3 grid h-[13vh] place-items-center overflow-hidden rounded-box bg-black leading-none whitespace-nowrap"
    style="font-size:{5.33 * (app.prefs.subsize ?? 1)}vh"
  >
    {t('Good evening!')}
  </p>
</div>
