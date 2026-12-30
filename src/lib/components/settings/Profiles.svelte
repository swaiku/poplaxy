<script lang="ts">
  import { Pencil, Plus, Trash2 } from '@lucide/svelte'
  import { onMount, tick } from 'svelte'
  import { t } from '$lib/i18n'
  import { phone } from '$lib/platform'
  import { app, asksProfile, setPref } from '$lib/state/app.svelte'
  import { addProfile, canRemove, guest, removeProfile, switchProfile, updateProfile, watching } from '$lib/state/profiles.svelte'
  import { closeFirst, openTab } from '$lib/state/navigation'
  import { COLORS } from '$lib/utils/profiles'
  import { focus, keyboardOnDemand } from '$lib/utils/remote'
  import Avatar, { DRAWINGS } from '../Avatar.svelte'
  import Group from './Group.svelte'
  import Toggle from './Toggle.svelte'

  /** In the welcome guide: the profile in use is unfolded, and there is no way out before the end. */
  let { welcome = false }: { welcome?: boolean } = $props()

  // svelte-ignore state_referenced_locally
  let editing = $state(welcome ? app.profile : undefined) // id of the unfolded profile
  let removing = $state<string>() // pressed once: the second press removes it
  const asks = $derived(asksProfile(app.prefs, app.profiles.length))

  const fieldId = (id: string) => `profile-${id || 'first'}`
  async function add() {
    editing = addProfile()
    await tick()
    focus(document.getElementById('profile-name'))
  }
  async function close() {
    const id = editing!
    document.getElementById('profile-name')?.blur() // keeps the name being typed
    editing = undefined
    await tick()
    focus(document.getElementById(fieldId(id)))
  }
  // Going back first folds the profile.
  onMount(() =>
    closeFirst(() => {
      if (editing === undefined) return false
      close()
      return true
    }),
  )
  async function remove(id: string) {
    if (removing !== id) return (removing = id)
    editing = undefined
    removeProfile(id)
    await tick()
    focus(document.getElementById('profile-add'))
  }
</script>

{#if !welcome}
  <p class="text-sm text-faint">
    {t(
      'When several people share this device. Each one has their own progress, their lists and the settings under their name; the rest is shared.',
    )}
  </p>
{/if}
<ul class="rows shrink-0 overflow-hidden rounded-box border border-white/10 bg-base-200">
  {#each app.profiles as profile (profile.id)}
    {const open = $derived(editing === profile.id)}
    {const used = $derived(watching().some((p) => p.id === profile.id))}
    <li class="border-b border-white/10 p-2 last:border-0">
      <div class="flex items-center gap-2">
        <button
          id={fieldId(profile.id)}
          class="plain flex min-w-0 flex-1 items-center gap-4 px-3 py-2"
          aria-expanded={open}
          aria-label={t('Edit {name}', { name: profile.name })}
          onclick={() => (open ? close() : (editing = profile.id))}
        >
          <Avatar {profile} class="size-11 text-lg" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-semibold">{profile.name}</span>
            {#if used}<span class="block text-sm font-normal opacity-60">{t('In use')}</span>{/if}
          </span>
          <span class="flex shrink-0 items-center gap-2 rounded-field bg-white/10 px-4 py-2 text-sm font-semibold"
            ><Pencil class="size-4" /><span class="docked:sr-only">{open ? t('Done') : t('Edit')}</span></span
          >
        </button>
        {#if !phone && !welcome && !used}
          <button
            id="profile-use-{profile.id || 'first'}"
            class="btn mr-3"
            aria-label={t('Switch to {name}', { name: profile.name })}
            onclick={() => {
              switchProfile(profile.id)
              tick().then(() => focus(document.getElementById(fieldId(profile.id))))
            }}>{t('Use')}</button
          >
        {/if}
      </div>
      {#if open}
        <div class="flex flex-col gap-4 px-3 pt-4 pb-3">
          <label class="text-sm text-faint" for="profile-name">{t('Name')}</label>
          <input
            id="profile-name"
            {@attach keyboardOnDemand}
            class="input input-lg -mt-2 w-full"
            type="text"
            autocomplete="off"
            maxlength="20"
            value={profile.name}
            onchange={(e) => {
              updateProfile(profile.id, { name: e.currentTarget.value.trim() })
              e.currentTarget.value = profile.name
            }}
          />
          <p class="text-sm text-faint">{t('Color')}</p>
          <div class="-mt-2 flex flex-wrap gap-2" role="group" aria-label={t('Color')}>
            {#each COLORS as color, i (color)}
              <button
                id="avatar-color-{i}"
                class="tile size-10 cursor-pointer rounded-full border-4 phone:size-12 {profile.color === color
                  ? 'border-white'
                  : 'border-transparent'}"
                style:background={color}
                aria-label={t('Color {number}', { number: i + 1 })}
                aria-pressed={profile.color === color}
                onclick={() => updateProfile(profile.id, { color })}
              ></button>
            {/each}
          </div>
          <p class="text-sm text-faint">{t('Drawing')}</p>
          <div class="-mt-2 flex flex-wrap gap-2" role="group" aria-label={t('Drawing')}>
            {#each DRAWINGS as icon, i (icon)}
              <button
                id="avatar-icon-{i}"
                class="tile cursor-pointer rounded-full border-4 {(profile.icon ?? '') === icon ? 'border-white' : 'border-transparent'}"
                aria-label={t('Drawing {number}', { number: i + 1 })}
                aria-pressed={(profile.icon ?? '') === icon}
                onclick={() => updateProfile(profile.id, { icon })}
                ><Avatar profile={{ ...profile, icon }} class="size-11 text-lg" /></button
              >
            {/each}
          </div>
          {#if canRemove(profile.id)}
            <button
              id="profile-remove"
              class="btn btn-lg self-start"
              onblur={() => (removing = undefined)}
              onclick={() => remove(profile.id)}
              ><Trash2 class="size-5" />{removing === profile.id
                ? t('Delete everything of this profile?')
                : t('Delete this profile')}</button
            >
          {:else}
            <p class="text-sm text-faint">
              {profile.id ? t('To delete it, switch to another profile first.') : t('The first profile cannot be deleted.')}
            </p>
          {/if}
        </div>
      {/if}
    </li>
  {/each}
</ul>
<button id="profile-add" class="btn btn-lg self-start" onclick={add}><Plus class="size-5" />{t('Add a profile')}</button>
<Group title={t('At startup')}>
  <Toggle
    id="profile-ask"
    on={asks}
    label={t('Ask who is watching')}
    hint={t('Otherwise, the last profile is used.')}
    onclick={() => setPref('askProfile', !asks)}
  />
</Group>
{#if !phone && !welcome && app.profile !== guest.id}
  <div class="flex flex-col items-start gap-3">
    <p class="text-sm text-faint">
      {t('For someone passing by: what a guest watches, likes or searches is forgotten when they leave or when the app closes.')}
    </p>
    <button
      id="profile-guest"
      class="btn btn-lg"
      onclick={() => {
        switchProfile(guest.id)
        openTab('home', {})
      }}>{t('Continue as a guest')}</button
    >
  </div>
{/if}
