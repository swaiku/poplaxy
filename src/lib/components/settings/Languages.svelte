<script lang="ts">
  // Languages by priority, for the audio and the subtitles.
  import { Plus, X } from '@lucide/svelte'
  import { onMount, tick } from 'svelte'
  import { t } from '$lib/i18n'
  import { phone } from '$lib/platform'
  import { langName } from '$lib/player/engine.svelte'
  import { closeFirst } from '$lib/state/navigation'
  import { capitalized, LANGUAGES } from '$lib/utils/languages'
  import { focus } from '$lib/utils/remote'
  import Sortable from './Sortable.svelte'
  let { id, value, onchange }: { id: string; value: string[]; onchange: (value: string[]) => void } = $props()

  const items = $derived(value.map((l) => ({ key: l, label: capitalized(l) })))
  const others = $derived(LANGUAGES.filter((l) => !value.includes(l)))
  let adding = $state(false)
  const select = (i: number) =>
    tick().then(() => focus(document.getElementById(value.length ? `${id}-${Math.min(i, value.length - 1)}` : `${id}-add`)))

  function add(l: string) {
    onchange([...value, l])
    adding = false
    select(Infinity)
  }
  function remove(l: string, i: number) {
    onchange(value.filter((x) => x !== l))
    select(i)
  }
  // Going back first closes the language choice.
  onMount(() =>
    closeFirst(() => {
      const open = adding
      adding = false
      return open
    }),
  )
</script>

<Sortable {id} {items} onsort={onchange}>
  {#snippet actions({ key }, i)}
    <button
      id="{id}-remove-{i}"
      class="plain grid size-10 place-items-center rounded-field focus:bg-white/20 phone:size-12"
      aria-label={t('Remove {name}', { name: langName(key) })}
      onclick={() => remove(key, i)}><X class="size-5" /></button
    >
  {/snippet}
  {#if phone}
    <select
      id="{id}-add"
      class="select select-lg m-2 w-[calc(100%-1rem)]"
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
    <button
      id="{id}-add"
      class="plain flex w-full items-center gap-3 px-5 py-4 font-semibold"
      aria-expanded={adding}
      onclick={() => (adding = !adding)}><Plus class="size-5" />{t('Add a language')}</button
    >
    {#if adding}
      {#each others as l (l)}
        <button id="{id}-new-{l}" class="plain block w-full py-3 pl-13" onclick={() => add(l)}>{capitalized(l)}</button>
      {/each}
    {/if}
  {/if}
</Sortable>
