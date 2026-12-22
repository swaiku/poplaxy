<script>
  import { untrack } from 'svelte'
  import { fade } from 'svelte/transition'
  let { src } = $props()
  // Déjà en cache quand on vient de l'accueil : posée tout de suite pour que la transition soit continue.
  const initial = untrack(() => src)
  let shown = $state(initial)

  // L'image n'est posée qu'une fois décodée, et pas pendant un défilement rapide.
  $effect(() => {
    const url = src
    const t = setTimeout(async () => {
      if (url === shown) return
      if (!url) return (shown = undefined)
      const img = new Image()
      img.src = url
      // Réseau lent : mieux vaut un fond vide que l'image du titre précédent.
      setTimeout(() => url === src && shown !== url && (shown = undefined), 400)
      const ok = await img.decode().then(() => true, () => false)
      if (url === src) shown = ok ? url : undefined
    }, 180)
    return () => clearTimeout(t)
  })
</script>

<div class="vt-backdrop absolute inset-0">
  <div class="absolute top-0 right-0 h-[80%] w-[80%] overflow-hidden narrow:h-[60%] narrow:w-full">
    {#key shown}
      {#if shown}
        <img src={shown} alt="" class="absolute inset-0 size-full object-cover object-top {shown === initial ? '' : 'settle'}" transition:fade={{ duration: 300 }} />
      {/if}
    {/key}
    <div class="absolute inset-0 bg-linear-to-r from-base-100 via-base-100/40 to-transparent"></div>
    <div class="absolute inset-0 bg-linear-to-t from-base-100 via-base-100/30 to-transparent"></div>
  </div>
</div>
