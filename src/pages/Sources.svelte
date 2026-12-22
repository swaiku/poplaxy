<script>
  import { tick } from 'svelte'
  import Backdrop from '../Backdrop.svelte'
  import { app, play } from '../lib/store.svelte.js'
  import { focusFirst } from '../lib/remote.js'
  let { meta, video, request } = $props()
  import { pick, describe } from '../lib/streams.js'
  let result = $state.raw()
  const chosen = $derived(result && pick(result.streams, app.progress.find((e) => e.meta.id === meta.id)?.source))
  request.then(async (r) => {
    result = r
    await tick()
    focusFirst()
  })
</script>

<!-- Même zone que la fiche, sinon la transition déforme le contenu en passant de l'une à l'autre. -->
<Backdrop src={meta.background ?? meta.poster} />
<div class="vt-content scroller absolute inset-0 bg-base-100/70">
<div class="mx-auto flex max-w-4xl flex-col gap-3 px-4 py-16">
  <h1 class="text-3xl font-extrabold">{meta.name}{video.episode ? ` · S${video.season} É${video.episode}` : ''}</h1>
  {#if !result}
    <span class="loading loading-spinner loading-xl"></span>
  {:else}
    <p class="text-sm text-white/60">{result.streams.length} source(s) lisible(s){result.skipped ? `, ${result.skipped} ignorée(s) car sans lien direct` : ''}</p>
    {#each result.streams as s, i (i)}
      <button id="source-{i}" style="--i:{Math.min(i, 9)}" class="tile enter relative shrink-0 overflow-hidden cursor-pointer rounded-box border border-white/10 bg-base-200 p-4 text-left" onclick={() => play($state.snapshot(meta), $state.snapshot(video), s)}>
        <span class="flex items-center gap-2 font-semibold">{s.name ?? 'Source'}<span class="badge badge-sm">{s.addon}</span>{#each describe(s).tags as tag (tag)}<span class="badge badge-sm border-white/20 bg-white/10 text-white">{tag}</span>{/each}{#if s === chosen}<span class="badge badge-sm badge-accent">Choisie par « Lire »</span>{/if}</span>
        <span class="line-clamp-3 text-sm whitespace-pre-line text-white/60">{s.title ?? s.description ?? ''}</span>
      </button>
    {:else}
      <p>{result.asked ? 'Aucune source lisible pour ce titre.' : "Aucune extension ne fournit de vidéo pour ce titre. Ajoutes-en une dans l'onglet Extensions."}</p>
    {/each}
  {/if}
</div>
</div>
