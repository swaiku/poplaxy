<script lang="ts">
  import { Check, Heart, Star } from '@lucide/svelte'
  import picture from '../../../assets/preview-light.jpg'
  import { t } from '$lib/i18n'
  import { app, setPref } from '$lib/state/app.svelte'
  import { fetchCatalog, rowsOf } from '$lib/state/catalog'
  import type { CardInfo } from '$lib/types'
  import Poster from '../Poster.svelte'
  import Group from './Group.svelte'
  import Steps from './Steps.svelte'
  import Toggle from './Toggle.svelte'

  const uid = $props.id()
  // One title of each kind, as they do not have the same pictures.
  const samples = $derived(
    (['movie', 'series', 'anime'] as const).flatMap((screen) => rowsOf(screen).find((c) => c.ranked) ?? rowsOf(screen)[0] ?? []),
  )
  const first = (url: string) =>
    fetchCatalog(url).then(
      ([meta]) => meta,
      () => undefined,
    )

  // `sample`: what is written at the bottom of the poster.
  const infos: { id: CardInfo; label: string; sample?: string }[] = [
    { id: 'rank', label: t('Rank') },
    { id: 'release', label: t('Releases') },
    { id: 'title', label: t('Title'), sample: 'Sintel' },
    { id: 'rating', label: t('IMDb rating'), sample: '7.4' },
    { id: 'kind', label: t('Movie or series'), sample: t('Movie') },
    { id: 'genre', label: t('Genre'), sample: t('Fantasy') },
    { id: 'year', label: t('Year'), sample: '2010' },
    { id: 'seasons', label: t('Seasons'), sample: t('{count} seasons', { count: 3 }) },
    { id: 'runtime', label: t('Length'), sample: '15 min' },
    { id: 'progress', label: t('Progress') },
    { id: 'mine', label: t('What I think') },
  ]
  const toggle = (id: CardInfo) => {
    const { card } = app.prefs
    setPref('card', card.includes(id) ? card.filter((x) => x !== id) : [...card, id])
  }
</script>

<!-- A small poster with only this on it, where Poster.svelte puts it. -->
{#snippet sketch(id: CardInfo, sample?: string)}
  <span
    class="relative block h-24 w-16 overflow-hidden rounded-lg text-[0.65rem] leading-tight font-semibold text-white"
    aria-hidden="true"
  >
    <img src={picture} alt="" class="absolute inset-0 size-full object-cover object-[55%]" />
    {#if id === 'rank'}<span class="relative mx-auto block w-fit rounded-b-md bg-black/85 px-1.5 py-0.5"
        >{t('No. {rank}', { rank: 1 })}</span
      >
    {:else if id === 'release'}<span class="relative mx-auto block w-fit rounded-b-md bg-accent px-1.5 py-0.5 text-accent-content"
        >{t('Just released')}</span
      >
    {:else if id === 'mine'}<span
        class="absolute top-1.5 right-1.5 flex flex-col gap-0.5 *:grid *:size-5 *:place-items-center *:rounded-full *:bg-black/80"
        ><span><Heart class="size-3 fill-current" /></span><span class="text-accent">9</span></span
      >
    {:else if id === 'progress'}<span class="absolute inset-x-1.5 bottom-1.5 h-1 rounded-full bg-white/30"
        ><span class="block h-full w-1/2 rounded-full bg-accent"></span></span
      >
    {:else}<span
        class="absolute inset-x-0 bottom-0 flex items-center justify-center gap-0.5 bg-linear-to-t from-black/95 via-black/70 to-transparent pt-6 pb-1.5"
        >{#if id === 'rating'}<Star class="size-3 fill-accent text-accent" />{/if}<span class={id === 'title' ? 'text-xs font-bold' : ''}
          >{sample}</span
        ></span
      >{/if}
  </span>
{/snippet}

<!-- Out of the way of the arrows, which cannot go through it. -->
<div inert class="lrud-ignore flex h-54 gap-4 overflow-hidden">
  {#each samples as catalog, i (catalog.key)}
    {#await first(catalog.url) then meta}
      {#if meta}<Poster wide {meta} {i} uid="{uid}-{i}" rank={catalog.ranked ? 1 : undefined} />{/if}
    {/await}
  {/each}
</div>
<Group
  title={t('Shown on the posters')}
  hint={t(
    'What you have seen, your list and the titles of anime always show. The rank stops at 10, and a TMDB key is needed to know what is in cinemas.',
  )}
>
  <div>
    <div
      class="lrud-container grid grid-cols-6 gap-2 p-1 narrow:grid-cols-3 phone:grid-cols-3"
      role="group"
      aria-label={t('Shown on the posters')}
      data-block-exit="right"
    >
      {#each infos as { id, label, sample } (id)}
        {const on = $derived(app.prefs.card.includes(id))}
        <button
          id="card-{id}"
          role="switch"
          aria-checked={on}
          class="tile relative flex cursor-pointer flex-col items-center gap-2 rounded-field border-2 px-1 pt-3 pb-2 text-center text-xs leading-tight font-semibold {on
            ? 'border-accent bg-accent/15'
            : 'border-transparent text-faint'}"
          onclick={() => toggle(id)}
          >{@render sketch(id, sample)}{label}{#if on}<span
              class="absolute -top-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-accent text-accent-content"
              ><Check class="size-3.5 stroke-3" /></span
            >{/if}</button
        >
      {/each}
    </div>
  </div>
</Group>
<Group title={t('Episodes')}>
  <Toggle
    id="next-toggle"
    on={app.prefs.autoNext}
    label={t('Play the next episode automatically')}
    hint={t('Otherwise, the player closes at the end.')}
    onclick={() => setPref('autoNext', !app.prefs.autoNext)}
  />
  <Steps
    id="next-wait"
    label={t('Time to choose before the next episode')}
    hint={t('From the start of the credits, or just before the end when it is unknown.')}
    value={app.prefs.nextWait}
    min={10}
    max={30}
    step={5}
    text={(s) => t('{seconds} s', { seconds: s })}
    onchange={(v) => setPref('nextWait', v)}
  />
  <Toggle
    id="blur-toggle"
    on={app.prefs.blurUnseen}
    label={t('Blur the pictures of unwatched episodes')}
    hint={t('To avoid spoilers.')}
    onclick={() => setPref('blurUnseen', !app.prefs.blurUnseen)}
  />
</Group>
