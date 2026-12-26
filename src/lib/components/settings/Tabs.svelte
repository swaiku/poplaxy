<script lang="ts">
  // The tabs of the menu that can be added or removed: a list in the settings, large cards in the welcome guide.
  import { Check, Film, Radio, Tv } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { toggleTab } from '$lib/state/addons.svelte'
  import { app, setPref } from '$lib/state/app.svelte'
  import { fetchCatalog, rowsOf } from '$lib/state/catalog'
  import Torii from '../Torii.svelte'
  import Group from './Group.svelte'
  import Toggle from './Toggle.svelte'

  let { cards = false }: { cards?: boolean } = $props()

  const TABS = [
    { id: 'movie', label: t('Movies'), icon: Film },
    { id: 'series', label: t('Series'), icon: Tv },
    { id: 'anime', label: t('Anime'), icon: Torii },
    { id: 'radio', label: t('Radio'), icon: Radio },
  ] as const
  type Id = (typeof TABS)[number]['id']
  // The radio is a service of its own: nobody gets it without asking.
  const isOn = (id: Id) => (id === 'radio' ? !!app.prefs.radio : !app.prefs.hiddenTabs?.includes(id))
  const toggle = (id: Id) => (id === 'radio' ? setPref('radio', !app.prefs.radio) : toggleTab(id))

  // Posters of a card, fanned out while its tab is on: the front one, then one on each side.
  const FAN = ['z-1', '-translate-x-[38%] -rotate-12 scale-90', 'translate-x-[38%] rotate-12 scale-90']
  async function posters(id: Id) {
    const [first] = id === 'radio' ? [] : rowsOf(id)
    const metas = first ? await fetchCatalog(first.url).catch(() => []) : []
    return metas.flatMap((m) => m.poster ?? []).slice(0, FAN.length)
  }
</script>

{#snippet empty(Icon: (typeof TABS)[number]['icon'])}
  <Icon class="absolute inset-x-0 top-[30%] mx-auto size-12 text-white/20" />
{/snippet}

{#if cards}
  <div class="grid grid-cols-4 gap-4 narrow:grid-cols-2 narrow:gap-2">
    {#each TABS as { id, label, icon: Icon } (id)}
      {const on = $derived(isOn(id))}
      <button
        id="tab-{id}"
        role="switch"
        aria-checked={on}
        class="tile relative aspect-3/4 cursor-pointer overflow-hidden rounded-box border-2 bg-base-200 {on
          ? 'border-accent'
          : 'border-white/10'}"
        onclick={() => toggle(id)}
      >
        {#await posters(id)}{@render empty(Icon)}{:then list}
          {#if !list.length}{@render empty(Icon)}{/if}
          <span class="absolute inset-x-0 top-[12%] mx-auto block w-1/2 transition duration-300 {on ? '' : 'opacity-35 grayscale'}">
            {#each list as poster, i (poster)}
              <img
                src={poster}
                alt=""
                decoding="async"
                class="absolute inset-0 aspect-2/3 w-full rounded-lg object-cover shadow-lg transition duration-300 {on || !i
                  ? FAN[i]
                  : 'scale-90'}"
                onerror={(e) => e.currentTarget.remove()}
              />
            {/each}
          </span>
        {/await}
        <span
          class="absolute inset-x-0 bottom-0 z-1 flex items-center justify-center gap-2 bg-linear-to-t from-base-200 via-base-200/90 to-transparent px-2 pt-14 pb-5 text-xl font-bold narrow:pb-3 narrow:text-sm {on
            ? ''
            : 'text-white/50'}"><Icon class="size-5 narrow:size-4" />{label}</span
        >
        <span
          class="absolute top-3 right-3 z-1 grid size-7 place-items-center rounded-full narrow:top-1.5 narrow:right-1.5 narrow:size-5 {on
            ? 'bg-accent text-accent-content'
            : 'border-2 border-white/40 bg-black/40'}"
          >{#if on}<Check class="size-4 stroke-3 narrow:size-3" />{/if}</span
        >
      </button>
    {/each}
  </div>
{:else}
  <Group title={t('Menu')} hint={t('Home, Explore and Settings are always there.')}>
    {#each TABS as { id, label } (id)}
      <Toggle
        id="tab-{id}"
        on={isOn(id)}
        {label}
        hint={id === 'radio' ? t('Stations from all over the world, thanks to Radio Browser.') : undefined}
        onclick={() => toggle(id)}
      />
    {/each}
  </Group>
{/if}
