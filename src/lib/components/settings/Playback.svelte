<script lang="ts">
  import { ArrowUp, GripVertical, Plus, X } from '@lucide/svelte'
  import { onMount, tick } from 'svelte'
  import { t } from '$lib/i18n'
  import { phone } from '$lib/platform'
  import { langName } from '$lib/player/engine.svelte'
  import { app, setPref } from '$lib/state/app.svelte'
  import { closeFirst } from '$lib/state/navigation'
  import { capitalized, LANGUAGES } from '$lib/utils/languages'
  import { focus } from '$lib/utils/remote'
  import Toggle from './Toggle.svelte'

  const others = $derived(LANGUAGES.filter((l) => !app.prefs.audio.includes(l)))

  /* Audio languages: a line is picked up with OK then moved with the arrows, or dragged by its handle. */
  let list = $state<HTMLElement>()
  let held = $state<string | null>(null) // language being moved
  let adding = $state(false)
  const row = (i: number) =>
    tick().then(() =>
      focus(document.getElementById(app.prefs.audio.length ? `audio-${Math.min(i, app.prefs.audio.length - 1)}` : 'audio-add')),
    )

  function move(l: string, to: number) {
    const rest = app.prefs.audio.filter((x) => x !== l)
    if (to < 0 || to > rest.length || app.prefs.audio[to] === l) return
    setPref('audio', rest.toSpliced(to, 0, l))
  }
  function key(e: KeyboardEvent, i: number) {
    if (!held || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') return (held = null)
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    const to = e.key === 'ArrowUp' ? i - 1 : i + 1
    move(held, to)
    row(Math.max(0, to))
  }
  function drag(e: PointerEvent) {
    if (!held || !list) return
    const to = [...list.children].findIndex((li) => e.clientY < li.getBoundingClientRect().bottom)
    move(held, to < 0 ? app.prefs.audio.length - 1 : to)
  }
  function add(l: string) {
    setPref('audio', [...app.prefs.audio, l])
    adding = false
    row(Infinity)
  }
  function remove(l: string, i: number) {
    held = null
    setPref(
      'audio',
      app.prefs.audio.filter((x) => x !== l),
    )
    row(i)
  }
  // Going back first drops the held line or closes the language choice.
  onMount(() =>
    closeFirst(() => {
      const open = !!held || adding
      held = null
      adding = false
      return open
    }),
  )
</script>

<div>
  <h2 class="text-lg font-bold">{t('Audio languages, by priority')}</h2>
  <p class="text-sm text-white/60">
    {t(
      'The first one available is used, and sources that announce it go first. Without a choice, the default language of the file is used.',
    )}
  </p>
</div>
<div class="shrink-0 overflow-hidden rounded-box border border-white/10 bg-base-200">
  <!-- No key: the lines stay in place and only their text changes, so the focus and the drag are never lost. -->
  <ol bind:this={list}>
    {#each app.prefs.audio as l, i}
      <li class="flex items-center gap-2 border-b border-white/10 p-2 {held === l ? 'bg-white/15' : ''}">
        <!-- Outside the button: Firefox does not send gestures to the content of a button. -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <span
          class="cursor-grab touch-none p-3"
          onpointerdown={(e) => {
            e.preventDefault()
            e.currentTarget.setPointerCapture(e.pointerId)
            held = l
          }}
          onpointermove={drag}
          onpointerup={() => (held = null)}
          onpointercancel={() => (held = null)}><GripVertical class="size-5 opacity-60" /></span
        >
        {#if phone}
          <span class="w-4 tabular-nums opacity-60">{i + 1}</span>
          <span class="min-w-0 flex-1 truncate font-semibold">{capitalized(l)}</span>
          {#if i}<button
              id="audio-up-{i}"
              class="btn btn-ghost btn-square size-12"
              aria-label={t('Move {name} up', { name: langName(l) })}
              onclick={() => move(l, i - 1)}><ArrowUp class="size-5" /></button
            >{/if}
        {:else}
          <button
            id="audio-{i}"
            class="btn btn-ghost min-w-0 flex-1 justify-start gap-3"
            aria-pressed={held === l}
            aria-label={t('{name}, priority {place}, move', { name: langName(l), place: i + 1 })}
            onclick={(e) => e.detail || (held = held ? null : l)}
            onkeydown={(e) => key(e, i)}
          >
            <span class="w-4 tabular-nums opacity-60">{i + 1}</span>
            <span class="truncate">{capitalized(l)}</span>
          </button>
        {/if}
        <button
          id="audio-remove-{i}"
          class="btn btn-ghost btn-square phone:size-12"
          aria-label={t('Remove {name}', { name: langName(l) })}
          onclick={() => remove(l, i)}><X class="size-5" /></button
        >
      </li>
    {/each}
  </ol>
  <div class="p-2">
    {#if phone}
      <select
        id="audio-add"
        class="select select-lg w-full"
        aria-label={t('Add a language')}
        value=""
        onchange={(e) => {
          const l = e.currentTarget.value
          e.currentTarget.value = ''
          add(l)
        }}
      >
        <option value="" disabled>{t('Add a language…')}</option>
        {#each others as l (l)}<option value={l}>{capitalized(l)}</option>{/each}
      </select>
    {:else}
      <button id="audio-add" class="btn btn-ghost w-full justify-start gap-3" aria-expanded={adding} onclick={() => (adding = !adding)}
        ><Plus class="size-5" />{t('Add a language')}</button
      >
      {#if adding}
        {#each others as l (l)}
          <button id="audio-new-{l}" class="btn btn-ghost w-full justify-start pl-12" onclick={() => add(l)}
            ><span class="inline-block first-letter:uppercase">{langName(l)}</span></button
          >
        {/each}
      {/if}
    {/if}
  </div>
</div>
{#if app.prefs.audio.length > 1}
  <p class="text-sm text-white/60" role="status">
    {phone
      ? t('Drag a language by its handle, or move it up with the arrow.')
      : held
        ? t('Up and down to move, OK to drop.')
        : t('OK on a language to move it, or drag it by its handle.')}
  </p>
{/if}
<Toggle
  id="skip-toggle"
  on={app.prefs.skip}
  label={t('Skip the intro and the credits')}
  hint={t('Asks TheIntroDB for the marks, so it receives the title you are watching.')}
  onclick={() => setPref('skip', !app.prefs.skip)}
/>
