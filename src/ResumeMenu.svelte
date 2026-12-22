<script>
  import { tick, untrack } from 'svelte'
  import { fade } from 'svelte/transition'
  import { Play, RotateCcw, Info, List, CheckCheck, Trash2 } from '@lucide/svelte'
  import { app, fetchStreams, forget, markWatched, push, resume } from './lib/store.svelte.js'
  import { focus, focusFirst } from './lib/remote.js'
  const props = $props()
  // Copiés à l'ouverture : les props disparaissent dès la fermeture, alors qu'il reste à rendre la sélection à la carte.
  const { entry, from, onclose } = untrack(() => ({ ...props }))
  const { meta, video } = entry
  const series = meta.type === 'series'
  let busy = $state('')
  let box = $state()

  const page = app.stack.at(-1)
  const card = from.getBoundingClientRect()
  const above = card.top > innerHeight / 2 // la fenêtre s'ouvre du côté où il y a la place

  function close() {
    page.onback = undefined
    onclose()
    tick().then(() => (from.isConnected ? focus(from) : focusFirst()))
    return true
  }
  page.onback = close
  $effect(() => {
    box.querySelector('button').focus()
    return () => (page.onback = undefined)
  })

  // Le lancement peut attendre les extensions : la fenêtre reste ouverte avec un indicateur.
  async function run(name, action) {
    if (busy) return
    busy = name
    await action()
    page.focus = from // au retour, la sélection revient sur la carte et non sur ce menu disparu
    close()
  }
  const time = (s) => `${Math.floor(s / 60)} min`
</script>

{#snippet item(id, Icon, label, action, hint)}
  <button id="menu-{id}" role="menuitem" class="choice justify-start! gap-3" onclick={() => run(id, action)}>
    {#if busy === id}<span class="loading loading-spinner size-5"></span>{:else}<Icon class="size-5 shrink-0" />{/if}
    <span class="flex-1">{label}</span>{#if hint}<span class="text-xs opacity-60">{hint}</span>{/if}
  </button>
{/snippet}

<button tabindex="-1" class="fixed inset-0 z-20 bg-black/40" aria-label="Fermer" onclick={close} transition:fade={{ duration: 120 }}></button>
<div bind:this={box} data-modal role="menu" aria-label="Options de {meta.name}" class="glass fixed z-30 w-76 rounded-3xl p-2" style="left:clamp(0.75rem, {card.left}px, 100vw - 19.75rem);{above ? `bottom:${innerHeight - card.top + 12}px` : `top:${Math.min(card.bottom + 12, innerHeight - 340)}px`}" transition:fade={{ duration: 150 }}>
  {@render item('play', Play, entry.pos ? 'Reprendre' : 'Lire', () => resume(entry), entry.dur > entry.pos && entry.pos ? `reste ${time(entry.dur - entry.pos)}` : '')}
  {#if entry.pos}{@render item('restart', RotateCcw, 'Recommencer du début', () => resume(entry, 0))}{/if}
  {@render item('sources', List, 'Changer de source', () => push('sources', { meta, video, request: fetchStreams(meta.type, video.id) }))}
  {@render item('detail', Info, series ? 'Voir les épisodes' : 'Voir la fiche', () => push('detail', { preview: meta }))}
  {@render item('watched', CheckCheck, series ? 'Épisode vu, passer au suivant' : 'Marquer comme vu', () => markWatched(entry))}
  {@render item('forget', Trash2, 'Retirer de la liste', () => forget(meta.id))}
</div>
