<script lang="ts">
  import { Plus, RotateCcw, Star, X } from '@lucide/svelte'
  import { tick } from 'svelte'
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import { available, rowsOf, shown } from '$lib/state/catalog'
  import { LIBRE_KEY } from '$lib/state/defaults'
  import { fetchOwn } from '$lib/state/mdblist'
  import type { Catalog, Screen, ScreenCatalogs } from '$lib/types'
  import { focus, focusIfLost } from '$lib/utils/remote'
  import Sortable from './Sortable.svelte'

  // The lists of the account may have changed; when it cannot be reached, those already known stay.
  const { mdblist } = app.prefs
  if (mdblist)
    fetchOwn(mdblist).then(
      (own) => setPref('mdblistOwn', own),
      () => {},
    )

  const ALL: { id: Screen; label: string }[] = [
    { id: 'home', label: t('Home') },
    { id: 'movie', label: t('Movies') },
    { id: 'series', label: t('Series') },
    { id: 'anime', label: t('Anime') },
  ]
  const SCREENS = $derived(ALL.filter(({ id }) => !app.prefs.hiddenTabs?.includes(id)))
  let screen = $state<Screen>('home')
  const own = $derived<ScreenCatalogs>(app.prefs.screens?.[screen] ?? {})
  const changed = $derived(!!app.prefs.screens?.[screen])
  const change = (patch?: ScreenCatalogs) => setPref('screens', { ...app.prefs.screens, [screen]: patch && { ...own, ...patch } })

  const items = $derived(rowsOf(screen).map((c) => ({ ...c, label: c.title })))
  const libre = (c: Catalog) => Number(c.key === LIBRE_KEY) // last here too
  const others = $derived(
    available(screen)
      .filter((c) => !shown(c, screen))
      .map((c) => ({ ...c, label: c.title }))
      .toSorted((a, b) => libre(a) - libre(b)),
  )
  const groups = $derived([...new Set(others.map((c) => c.addon))])

  const without = (list: keyof ScreenCatalogs, key: string) => (own[list] ?? []).filter((k) => k !== key)
  const star = (key: string, on: boolean) => change({ spotlight: on ? [...without('spotlight', key), key] : without('spotlight', key) })

  function add({ key }: Catalog, i: number) {
    change({ order: [...items.map((c) => c.key), key], added: [...without('added', key), key], hidden: without('hidden', key) })
    keepFocus('catalog-add', Math.min(i, others.length - 1))
  }
  function remove({ key }: Catalog, i: number) {
    change({ added: without('added', key), hidden: [...without('hidden', key), key], spotlight: without('spotlight', key) })
    keepFocus('catalog-remove', Math.min(i, items.length - 1))
  }
  /** When the button pressed is gone with its line, the closest one takes over. */
  async function keepFocus(id: string, i: number) {
    await tick()
    if (document.activeElement !== document.body) return
    focus(document.getElementById(`${id}-${i}`))
    focusIfLost()
  }
</script>

<div class="flex flex-wrap gap-2" data-block-exit="right">
  {#each SCREENS as { id, label } (id)}
    <button
      id="screen-{id}"
      class="btn phone:h-12 {screen === id ? 'btn-primary' : ''}"
      aria-pressed={screen === id}
      onclick={() => (screen = id)}>{label}</button
    >
  {/each}
</div>
<div>
  <h2 class="text-lg font-bold">{t('On this screen')}</h2>
  <p class="text-sm text-white/60">
    {t('The star puts the titles of a catalog in large at the top of the screen; without any star, Poplaxy chooses.')}
  </p>
</div>
{#if items.length}
  <Sortable id="catalog" {items} detail={(c) => c.addon} onsort={(order) => change({ order })}>
    {#snippet actions(item, i)}
      {const { key, label } = $derived(item)}
      {const starred = $derived(!!own.spotlight?.includes(key))}
      <button
        id="catalog-star-{i}"
        class="plain flex h-10 items-center gap-2 rounded-xl px-3 text-sm focus:bg-white/20 phone:h-12 {starred ? '' : 'text-white/50'}"
        aria-pressed={starred}
        aria-label={t('Feature {name}', { name: label })}
        title={t('Feature {name}', { name: label })}
        onclick={() => star(key, !starred)}
        ><Star class="size-5 {starred ? 'fill-accent text-accent' : ''}" /><span class="narrow:hidden phone:hidden">{t('Featured')}</span
        ></button
      >
      <button
        id="catalog-remove-{i}"
        class="plain grid size-10 place-items-center rounded-xl focus:bg-white/20 phone:size-12"
        aria-label={t('Remove {name}', { name: label })}
        title={t('Remove {name}', { name: label })}
        onclick={() => remove(item, i)}><X class="size-5" /></button
      >
    {/snippet}
  </Sortable>
{:else}<p class="text-white/60">{t('No catalog: add some from the list below.')}</p>{/if}

{#if changed}<button
    id="catalog-reset"
    class="btn self-start phone:h-12"
    onclick={() => {
      change()
      tick().then(() => focus(document.getElementById(`screen-${screen}`)))
    }}><RotateCcw class="size-4" />{t('Back to the default catalogs')}</button
  >{/if}

{#if others.length}
  <h2 class="mt-4 text-lg font-bold">{t('Available')}</h2>
  {#each groups as group (group)}
    <section class="flex shrink-0 flex-col gap-2">
      <h3 class="text-sm font-semibold text-white/60">{t(group)}</h3>
      <div class="rows overflow-hidden rounded-box border border-white/10 bg-base-200">
        {#each others as item, i (item.key)}
          {#if item.addon === group}
            <button
              id="catalog-add-{i}"
              class="plain flex min-h-12 w-full items-center gap-3 border-b border-white/10 px-5 py-3 last:border-0"
              aria-label={t('Add {name}', { name: item.label })}
              onclick={() => add(item, i)}
              ><span class="min-w-0 flex-1 truncate font-semibold">{item.label}</span><Plus class="size-5 opacity-60" /></button
            >
          {/if}
        {/each}
      </div>
    </section>
  {/each}
{/if}
