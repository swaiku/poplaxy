<script lang="ts">
  // "Who is watching?", at startup or from the menu.
  import { Check, Users } from '@lucide/svelte'
  import { onMount } from 'svelte'
  import { t } from '$lib/i18n'
  import Avatar from '$lib/components/Avatar.svelte'
  import { app } from '$lib/state/app.svelte'
  import { closeFirst, openTab } from '$lib/state/navigation'
  import { guest, switchProfile } from '$lib/state/profiles.svelte'

  let picked = $state<string[]>() // while choosing several people, in the order they were picked
  const people = $derived(picked ? app.profiles : [...app.profiles, guest])

  function choose(id: string) {
    if (picked) picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]
    else enter([id])
  }
  function enter([id, ...others]: string[]) {
    switchProfile(id, others)
    openTab('home', {})
  }
  function manage() {
    sessionStorage.setItem('settings', 'profiles')
    openTab('settings', {})
  }
  onMount(() =>
    closeFirst(() => {
      const choosing = !!picked
      picked = undefined
      return choosing
    }),
  )
</script>

<div class="vt-content scroller flex h-full flex-col items-center gap-12 px-(--gutter) py-16">
  <div class="mt-auto text-center">
    <h1 class="page-title">{picked ? t('Who is watching together?') : t('Who is watching?')}</h1>
    {#if picked}<p class="mt-3 max-w-xl text-soft">
        {t('What you watch counts for everyone. The first one picked brings their menu, languages and lists.')}
      </p>{/if}
  </div>
  <div class="flex flex-wrap justify-center gap-10" data-block-exit="left right">
    {#each people as profile (profile.id)}
      {const place = $derived(picked?.indexOf(profile.id) ?? -1)}
      <button
        id="profile-{profile.id || 'first'}"
        data-first={profile.id === app.profile || undefined}
        class="group flex w-32 cursor-pointer flex-col items-center gap-4 outline-none"
        aria-pressed={picked ? place >= 0 : undefined}
        onclick={() => choose(profile.id)}
      >
        <span class="relative {picked && place < 0 ? 'opacity-50' : ''}">
          <Avatar
            {profile}
            class="size-32 text-5xl outline-offset-4 outline-white transition-transform group-focus:scale-105 group-focus:outline-3"
          />
          {#if place >= 0}<span class="absolute right-0 bottom-0 grid size-9 place-items-center rounded-full bg-white text-black"
              ><Check class="size-5" strokeWidth={3} /></span
            >{/if}
        </span>
        <span class="w-full truncate text-center text-lg font-semibold">{profile.name}</span>
      </button>
    {/each}
  </div>
  <div class="mb-auto flex flex-wrap justify-center gap-3" data-block-exit="left right">
    {#if picked}
      <button id="together-start" class="btn btn-lg" disabled={picked.length < 2} onclick={() => picked && enter(picked)}
        >{t("Let's go")}</button
      >
      <button id="together-cancel" class="btn btn-lg btn-ghost" onclick={() => (picked = undefined)}>{t('Cancel')}</button>
    {:else}
      {#if app.profiles.length > 1}<button id="together" class="btn btn-lg" onclick={() => (picked = [])}
          ><Users class="size-5" />{t('Watch together')}</button
        >{/if}
      <button id="profiles-manage" class="btn btn-lg" onclick={manage}>{t('Manage profiles')}</button>
    {/if}
  </div>
</div>
