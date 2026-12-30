<script lang="ts" generics="T extends string | undefined">
  // One choice among many, or several, in a list over the page, with a search when it is long.
  import { Check, ChevronDown, Search } from '@lucide/svelte'
  import { onMount } from 'svelte'
  import { t } from '$lib/i18n'
  import { platform } from '$lib/platform'
  import { focus, isTyping, keyboardOnDemand } from '$lib/utils/remote'
  import { showsMore } from '$lib/utils/overflow'
  import { plain } from '$lib/utils/search'
  import Modal from './Modal.svelte'

  interface Props {
    label: string
    options: readonly (readonly [value: T, label: string])[]
    value?: T
    /** Instead of `value`, when several can be chosen: `onpick` then adds or takes away, and the list stays open. */
    values?: readonly T[]
    onpick: (value: T) => void
    /** After a choice, or when going back. */
    onclose: () => void
  }
  let { label, options, value, values, onpick, onclose }: Props = $props()
  const LONG = 10 // choices
  let list: HTMLElement
  let input = $state<HTMLInputElement>()
  let text = $state('')
  const found = $derived(options.filter(([, name]) => plain(name).includes(plain(text))))

  function pick(option: T) {
    onpick(option)
    if (values) text = ''
    else onclose()
  }
  // Physical keyboard: typing from the list goes to the field.
  function typeAhead(e: KeyboardEvent) {
    if (isTyping(e) && document.activeElement !== input) input?.focus()
  }

  onMount(() => focus(list.querySelector<HTMLElement>('[aria-selected="true"]') ?? list.querySelector('button'), true))
</script>

<svelte:window onkeydown={typeAhead} />

<!-- As high as the whole list, which must not jump while searching. -->
<Modal {label} {onclose} class="max-w-lg gap-3 p-5 {options.length > LONG ? 'h-160' : ''}">
  <h2 class="px-2 text-lg font-bold">{label}</h2>
  {#if options.length > LONG}
    <form
      class="shrink-0"
      role="search"
      onsubmit={(e) => {
        e.preventDefault()
        if (text && found[0]) pick(found[0][0])
      }}
    >
      <label class="input input-lg w-full gap-3 bg-base-300">
        <Search class="size-5 opacity-60" />
        <input
          id="pick-search"
          bind:this={input}
          {@attach keyboardOnDemand}
          bind:value={text}
          type="text"
          enterkeyhint="search"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          placeholder={t('Search')}
          aria-label={t('Search')}
        />
      </label>
    </form>
  {/if}
  <div class="relative flex min-h-0 flex-1 flex-col">
    <div
      bind:this={list}
      {@attach showsMore}
      role="listbox"
      aria-label={label}
      aria-multiselectable={!!values}
      class="scroller min-h-0 flex-1"
    >
      {#each found as [option, name], i (option)}
        {const on = $derived(values ? values.includes(option) : option === value)}
        <button id="pick-{i}" role="option" aria-selected={on} class="choice" onclick={() => pick(option)}
          >{name}{#if on}<Check class="size-5 shrink-0" />{/if}</button
        >
      {:else}<p class="px-4 py-3 text-faint" role="status">{t('No result for “{query}”.', { query: text })}</p>{/each}
    </div>
    <ChevronDown class="more-arrow pointer-events-none absolute bottom-0 left-1/2 size-6 -translate-x-1/2 opacity-0 transition-opacity" />
  </div>
  <!-- With a remote it is at the end of the whole list, and the back key is right there. -->
  {#if values && platform.pointer}<button id="pick-done" class="btn btn-lg shrink-0" onclick={onclose}>{t('Done')}</button>{/if}
</Modal>
