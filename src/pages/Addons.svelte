<script>
  import { app, addAddon, removeAddon, setPref, toast } from '../lib/store.svelte.js'
  let url = $state('')
  let busy = $state(false)
  let message = $state('')

  async function submit(e) {
    e.preventDefault()
    busy = true
    message = ''
    try {
      message = `${await addAddon(url)} est installée.`
      url = ''
    } catch (err) {
      toast(err.message)
    }
    busy = false
  }
</script>

<div class="vt-content scroller h-full">
<div class="mx-auto flex max-w-4xl flex-col gap-6 narrow:px-(--gutter) pt-28 pb-8">
  <form class="flex shrink-0 gap-3 p-1" onsubmit={submit}>
    <input id="addon-url" data-first class="input input-lg flex-1" type="text" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://…/manifest.json" aria-label="Adresse de l'extension" bind:value={url} />
    <button id="addon-add" class="btn btn-lg" disabled={busy || !url.trim()}>Installer</button>
  </form>
  <p class="text-sm text-white/60" role="status">{message || "Colle l'adresse d'une extension compatible Stremio. Elle voit les titres que tu ouvres : n'installe que celles en qui tu as confiance."}</p>
  <ul class="list shrink-0 rounded-box border border-white/10 bg-base-200">
    {#each app.addons as a, i (a.base)}
      <li class="list-row items-center">
        <div class="list-col-grow">
          <div class="font-semibold">{a.manifest?.name ?? a.base}</div>
          <div class="line-clamp-2 text-sm text-white/60">{a.manifest?.description ?? 'Injoignable pour le moment'}</div>
        </div>
        <button id="addon-{i}" class="btn btn-sm" onclick={() => removeAddon(a.base)} aria-label="Retirer {a.manifest?.name ?? a.base}">Retirer</button>
      </li>
    {/each}
  </ul>
  <button id="skip-toggle" role="switch" aria-checked={app.prefs.skip} class="btn h-auto shrink-0 justify-between rounded-box p-4 text-left" onclick={() => setPref('skip', !app.prefs.skip)}>
    <span>
      <span class="block font-semibold">Passer l'intro et le générique</span>
      <span class="block text-sm font-normal opacity-60">Demande les repères à TheIntroDB, qui reçoit donc le titre que tu regardes.</span>
    </span>
    <span class="badge {app.prefs.skip ? 'badge-accent' : ''}">{app.prefs.skip ? 'Activé' : 'Désactivé'}</span>
  </button>
</div>
</div>
