<script lang="ts">
  import { t } from '$lib/i18n'
  import { platform } from '$lib/platform'
  import { setPref } from '$lib/state/app.svelte'
  import * as mdblist from '$lib/state/mdblist'
  import { simkl } from '$lib/state/simkl.svelte'
  import * as tmdb from '$lib/state/tmdb'
  import logo from '../../../assets/tmdb.svg'
  import Discord from './Discord.svelte'
  import Integration from './Integration.svelte'
  import Simkl from './Simkl.svelte'

  /** In the welcome guide, Discord has its own step. */
  let { welcome = false }: { welcome?: boolean } = $props()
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
{#if simkl.available && !welcome}<Simkl />{/if}
{#if platform.discord && !welcome}<Discord />{/if}
