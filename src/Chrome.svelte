<script>
  import { ArrowLeft } from '@lucide/svelte'
  import { app, back } from './lib/store.svelte.js'

  // Sans barre de titre, tout le haut de la fenêtre qui n'est pas un bouton sert à la déplacer.
  const bare = (e) => window.linux && e.clientY < 56 && !e.target.closest('input, [role], nav, button:not([data-surface])')
  const drag = (e) => bare(e) && e.button === 0 && e.detail < 2 && window.linux.window('drag')
  const maximize = (e) => bare(e) && window.linux.window('maximize')
</script>

<svelte:window onpointerdown={drag} ondblclickcapture={maximize} />

<!-- Sur la TV, le bouton Retour de la télécommande suffit. Les boutons de fenêtre sont ceux de GNOME (linux/src/main.rs). -->
{#if !window.android && app.stack.length > 1}
  <button tabindex="-1" class="chrome icon glass vt-chrome fixed top-3 left-3 z-40" data-glass aria-label="Retour" title="Retour (Échap)" onclick={back}><ArrowLeft /></button>
{/if}
