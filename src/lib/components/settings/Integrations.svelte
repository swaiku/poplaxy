<script lang="ts">
  import { t } from '$lib/i18n'
  import { platform } from '$lib/platform'
  import { app, setPref } from '$lib/state/app.svelte'
  import * as mdblist from '$lib/state/mdblist'
  import * as tmdb from '$lib/state/tmdb'
  import logo from '../../../assets/tmdb.svg'
  import Group from './Group.svelte'
  import Integration from './Integration.svelte'
  import Toggle from './Toggle.svelte'
</script>

<Integration
  pref="tmdb"
  name="TMDB"
  title="The Movie Database"
  {logo}
  hint={t(
    'Catalogs, genres and descriptions in your language, instead of those of Cinemeta. On the page of a title, photos of the actors and the other movies of the saga.',
  )}
  href="https://www.themoviedb.org/settings/api"
  read={tmdb.readKey}
  check={tmdb.checkKey}
>
  {t('Poplaxy uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.')}
</Integration>
<Integration
  pref="mdblist"
  name="MDBList"
  title="MDBList"
  hint={t(
    'On the page of a title: more ratings, the advised age, its saga and similar titles. And more lists to turn on in the Catalogs section.',
  )}
  href="https://mdblist.com/preferences/#api"
  check={mdblist.checkKey}
  onremove={() => setPref('mdblistOwn', [])}
>
  {t('Ratings and lists via MDBList (mdblist.com).')}
</Integration>
{#if platform.discord}
  <Group title="Discord">
    <Toggle
      id="discord-toggle"
      on={!!app.prefs.discord}
      label={t('Show what I am doing on Discord')}
      hint={t('Your contacts see the title, the episode and the progress, or that you are looking for a movie. Never for a guest.')}
      onclick={() => setPref('discord', !app.prefs.discord)}
    />
  </Group>
{/if}
