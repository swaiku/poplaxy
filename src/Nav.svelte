<script>
  import { House, Film, Tv, Search, Puzzle } from '@lucide/svelte'
  import { app, openTab } from './lib/store.svelte.js'

  const tabs = [
    { label: 'Accueil', icon: House, page: 'home', props: {} },
    { label: 'Films', icon: Film, page: 'home', props: { type: 'movie' } },
    { label: 'Séries', icon: Tv, page: 'home', props: { type: 'series' } },
    { label: 'Recherche', icon: Search, page: 'search', props: {} },
    { label: 'Extensions', icon: Puzzle, page: 'addons', props: {} },
  ]
  const current = $derived(app.stack[0])
</script>

<nav class="vt-nav absolute flex top-6 left-1/2 z-10 -translate-x-1/2 narrow:top-3 narrow:left-3 narrow:translate-x-0 isolate flex-nowrap rounded-full glass p-1" data-block-exit="left right">
  {#each tabs as t (t.label)}
    {@const active = current.page === t.page && current.props.type === t.props.type}
    <button id="nav-{t.label}" data-first={active || undefined} class="pill relative h-10! px-4! {active ? '' : 'text-white/70'}" aria-current={active ? 'page' : undefined} onclick={() => !active && openTab(t.page, t.props)}>
      {#if active}<span class="vt-pill absolute inset-0 -z-1 rounded-full bg-white/20"></span>{/if}
      <t.icon class="size-4 narrow:size-5" /><span class="narrow:sr-only">{t.label}</span>
    </button>
  {/each}
</nav>
