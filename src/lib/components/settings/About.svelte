<script lang="ts">
  import { ChevronDown, Sparkles } from '@lucide/svelte'
  import about from 'virtual:about'
  import logo from '../../../assets/logo.svg'
  import { t } from '$lib/i18n'
  import { phone, platform } from '$lib/platform'
  import { app, setPref } from '$lib/state/app.svelte'
  import { push } from '$lib/state/navigation'
  import { update } from '$lib/state/update.svelte'
  import UpdateButton from '../UpdateButton.svelte'
  import Credit from './Credit.svelte'
  import Group from './Group.svelte'
  import Toggle from './Toggle.svelte'

  let licenses = $state(false) // several screens of names

  const REPOSITORY = 'https://github.com/swaiku/poplaxy'
  const LATEST = `${REPOSITORY}/releases/latest`
  const SERVICES = [
    ['Cinemeta, WatchHub, OpenSubtitles', t('Addons of Stremio: titles, streaming platforms, subtitles'), 'https://www.stremio.com'],
    ['Anime Kitsu', t('Addon: anime, from Kitsu'), 'https://anime-kitsu.strem.fun'],
    ['TMDB', t('Titles, actors and sagas, with your key'), 'https://www.themoviedb.org'],
    ['MDBList', t('Ratings and lists, with your key'), 'https://mdblist.com'],
    ['Simkl', t('Progress and list on several devices, with your account'), 'https://simkl.com'],
    ['AniList', t('Anime, characters and watch order'), 'https://anilist.co'],
    ['ARM', t('Matches the ids of the anime services'), 'https://arm.haglund.dev'],
    ['Wikidata', t('Rotten Tomatoes and Metacritic scores'), 'https://www.wikidata.org'],
    ['TheIntroDB', t('Times of the intros and credits'), 'https://theintrodb.org'],
    ['GitHub', t('Tells when a new version is out'), 'https://github.com'],
    ['Radio Browser', t('Radio stations, when you turn them on'), 'https://www.radio-browser.info'],
    ...(platform.discord ? [['Discord', t('Shows what you are watching, on Linux, when you turn it on'), 'https://discord.com']] : []),
  ]
  const ARTWORK = [
    ['Sintel', t('Pictures of the subtitle preview, © Blender Foundation'), 'CC BY 3.0', 'https://durian.blender.org'],
    ['Unbounded', t('Font of the logo'), 'OFL-1.1', 'https://github.com/w3f/unbounded'],
  ]
  const COMPONENTS = [
    { title: t('Interface'), list: about.web },
    ...(platform.components
      ? [{ title: { linux: 'Linux', android: 'Android' }[platform.components], list: about[platform.components] }]
      : []),
  ]
</script>

<div class="flex flex-col gap-3">
  <img src={logo} alt="Poplaxy" class="h-10 self-start" />
  <p class="font-semibold" id="about-version">{t('Version {version}', { version: about.version })}</p>
  <p class="text-sm text-faint">
    {t('Free software under the GPL-3.0-or-later license, without any warranty. It comes without any content.')}
  </p>
</div>
{#if platform.nativePlayer || phone}
  <Group title={t('Updates')}>
    {#if update.version}
      {#if platform.selfUpdate}
        <div><UpdateButton id="about-update" line /></div>
      {/if}
      <Credit
        name={t('Version {version} is available', { version: update.version })}
        detail={LATEST.replace('https://', '')}
        url={LATEST}
      />
    {/if}
    <Toggle
      id="updates-toggle"
      on={app.prefs.updates}
      label={t('Tell when a new version is out')}
      hint={t('Asks GitHub at startup. Nothing is installed without asking you.')}
      onclick={() => setPref('updates', !app.prefs.updates)}
    />
  </Group>
{/if}
<Group title={t('Source code')}>
  <Credit name="GitHub" detail={REPOSITORY.replace('https://', '')} url={REPOSITORY} />
</Group>

<Group
  title={t('Services')}
  hint={t(
    'Poplaxy is not affiliated with any of them. It uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.',
  )}
>
  {#each SERVICES as [name, detail, url] (name)}<Credit {name} {detail} {url} />{/each}
</Group>
<div class="flex flex-wrap gap-3">
  {#if !phone}<button
      id="welcome-again"
      class="btn btn-lg btn-primary [--btn-color:var(--color-accent)]!"
      onclick={() => push('welcome', {})}><Sparkles class="size-5" />{t('See the welcome guide again')}</button
    >{/if}
  <button id="about-licenses" class="btn btn-lg" aria-expanded={licenses} onclick={() => (licenses = !licenses)}
    >{t('Components and licenses')}<ChevronDown class="size-5 {licenses ? 'rotate-180' : ''}" /></button
  >
</div>
{#if licenses}
  <Group title={t('Images and fonts')}>
    {#each ARTWORK as [name, detail, license, url] (name)}<Credit {name} {detail} more={license} {url} />{/each}
  </Group>
  {#each COMPONENTS as { title, list } (title)}
    <Group title={t('Components · {name}', { name: title })}>
      {#each list as c (c.name)}<Credit name={c.name} detail={c.license} more={c.version} url={c.url} />{/each}
    </Group>
  {/each}
{/if}
