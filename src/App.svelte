<script>
  import { tick } from 'svelte'
  import { fly } from 'svelte/transition'
  import { app, refreshAddons } from './lib/store.svelte.js'
  import { startRemote, focus, focusFirst } from './lib/remote.js'
  import Chrome from './Chrome.svelte'
  import Player from './pages/Player.svelte'
  import Nav from './Nav.svelte'
  import Home from './pages/Home.svelte'
  import Search from './pages/Search.svelte'
  import Addons from './pages/Addons.svelte'
  import Genre from './pages/Genre.svelte'
  import Detail from './pages/Detail.svelte'
  import Sources from './pages/Sources.svelte'

  const pages = { home: Home, search: Search, addons: Addons, genre: Genre, detail: Detail, sources: Sources, player: Player }

  startRemote()
  refreshAddons()

  // Les pages du dessous restent montées : le retour est instantané et retrouve sa place.
  const top = $derived(app.stack.at(-1))
  $effect(() => {
    const entry = top
    tick().then(() => (entry.focus?.isConnected ? focus(entry.focus, true) : focusFirst()))
  })
</script>

{#each app.stack as entry, i (entry)}
  {@const Page = pages[entry.page]}
  <main class="absolute inset-0 overflow-clip" inert={i !== app.stack.length - 1}>
    <Page {...entry.props} />
    {#if i === 0}<Nav />{/if}
  </main>
{/each}

<Chrome />
{#if app.toast}
  <div class="toast toast-center z-50" role="alert" transition:fly={{ y: 40, duration: 250 }}><div class="alert alert-error">{app.toast}</div></div>
{/if}
