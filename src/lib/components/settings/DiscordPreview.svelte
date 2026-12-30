<script lang="ts">
  // What the contacts see, made by the same functions as what is sent to Discord.
  import icon from '../../../assets/icon.svg'
  import { t } from '$lib/i18n'
  import { app } from '$lib/state/app.svelte'
  import { episodeLine, JOKES } from '$lib/player/discord.svelte'
  import { browsing, listening, watching, type Activity } from '$lib/player/presence'
  import type { Meta, Video } from '$lib/types'
  import { clock } from '$lib/utils/time'

  const NOW = Date.now()
  const POS = 25 * 60_000 // ms
  const DUR = 90 * 60_000

  // The last title played, otherwise a free movie.
  const SINTEL: { meta: Meta; video: Video } = { meta: { id: 'tt1727587', type: 'movie', name: 'Sintel' }, video: { id: 'tt1727587' } }
  const last = $derived(app.progress[0] ?? SINTEL)
  const shown = $derived<{ title: string; card: string; list: string; activity: Activity }[]>([
    {
      title: t('During a movie or an episode'),
      card: t('Watching {name}', { name: 'Poplaxy' }),
      list: t('Watching {name}', { name: last.meta.name }),
      activity: watching(last.meta, episodeLine(last.video), { start: NOW - POS, end: NOW - POS + DUR }),
    },
    {
      title: t('While you choose'),
      card: t('Watching {name}', { name: 'Poplaxy' }),
      list: t('Watching {name}', { name: 'Poplaxy' }),
      activity: browsing(t('Looking for a movie'), JOKES[0], NOW - POS),
    },
    ...(app.prefs.radio
      ? [
          {
            title: t('On a radio'),
            card: t('Listening to {name}', { name: 'Poplaxy' }),
            list: t('Listening to {name}', { name: t('Title of the song') }),
            activity: listening(
              { id: '', name: t('Name of the station'), url: '', tags: [], quality: '' },
              t('Title of the song'),
              NOW - POS,
            ),
          },
        ]
      : []),
  ])
  // The logo of the activity is downloaded by Discord: the one of the app is the same.
  const isPoster = (image: string) => image.includes('metahub.space')
</script>

<div class="mt-1 grid grid-cols-2 gap-4 narrow:grid-cols-1 phone:grid-cols-1 {app.prefs.discord ? '' : 'opacity-50'}">
  {#each shown as { title, card, list, activity } (title)}
    {const { details, state, timestamps, assets } = $derived(activity)}
    <figure class="flex min-w-0 flex-col gap-2">
      <figcaption class="text-sm font-semibold text-faint">{title}</figcaption>
      <div class="flex-1 rounded-box border border-white/10 bg-base-100 p-4 text-sm">
        <p class="mb-3 truncate text-xs font-semibold text-soft">{card}</p>
        <div class="flex items-center gap-3">
          <span class="relative size-20 shrink-0">
            <img src={isPoster(assets.large_image) ? assets.large_image : icon} alt="" class="size-full rounded-lg object-cover" />
            {#if assets.small_image}<img
                src={icon}
                alt=""
                class="absolute -right-1.5 -bottom-1.5 size-7 rounded-full border-3 border-base-100"
              />{/if}
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">{details}</p>
            {#if state}<p class="line-clamp-2 text-soft">{state}</p>{/if}
            {#if timestamps.end}
              <div class="mt-2 flex items-center gap-2 text-xs text-soft tabular-nums">
                {clock(POS / 1000)}<progress class="progress h-1 flex-1" value={POS} max={DUR}></progress>{clock(DUR / 1000)}
              </div>
            {:else}<p class="mt-1 text-xs text-success tabular-nums">{clock(POS / 1000)}</p>{/if}
          </div>
        </div>
      </div>
      <p class="truncate text-xs text-faint">{t('In the list of contacts: {text}', { text: list })}</p>
    </figure>
  {/each}
</div>
