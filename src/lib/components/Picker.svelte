<script lang="ts" generics="T extends string | undefined">
  // One choice among many, in a list over the page, with a search when it is long.
  // To be placed outside of .vt-content, or the menu would cover it.
  import { Check, Search } from '@lucide/svelte'
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import { t } from '$lib/i18n'
  import { FADE } from '$lib/utils/motion'
  import { closeFirst } from '$lib/state/navigation'
  import { focus, keyboardOnDemand } from '$lib/utils/remote'
  import { showsMore } from '$lib/utils/overflow'
  import { plain } from '$lib/utils/search'

  interface Props {
    label: string
    options: readonly (readonly [value: T, label: string])[]
    value: T
    onpick: (value: T) => void
    /** After a choice, or when going back. */
    onclose: () => void
  }
  let { label, options, value, onpick, onclose }: Props = $props()
  const LONG = 10 // choices
  let list: HTMLElement
  let input = $state<HTMLInputElement>()
  let text = $state('')
  const found = $derived(options.filter(([, name]) => plain(name).includes(plain(text))))

  function pick(option: T) {
    onpick(option)
    onclose()
  }
  // Physical keyboard: typing from the list goes to the field.
  function typeAhead(e: KeyboardEvent) {
    if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey && document.activeElement !== input) input?.focus()
  }

  onMount(() => {
    focus(list.querySelector<HTMLElement>('[aria-selected="true"]') ?? list.querySelector('button'), true)
    return closeFirst(() => {
      onclose()
      return true
    })
  })
</script>

<svelte:window onkeydown={typeAhead} />

<div data-modal class="fixed inset-0 z-20 flex items-center justify-center p-(--gutter)" transition:fade={{ duration: FADE.quick }}>
  <button tabindex="-1" class="absolute inset-0 cursor-default bg-black/70" aria-hidden="true" onclick={onclose}></button>
  <!-- As high as the whole list, which must not jump while searching. -->
  <div
    class="relative flex max-h-full w-full max-w-lg flex-col gap-3 rounded-3xl border border-white/10 bg-base-200 p-5 {options.length > LONG
      ? 'h-160'
      : ''}"
  >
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
    <div bind:this={list} {@attach showsMore} role="listbox" aria-label={label} class="scroller min-h-0 flex-1">
      {#each found as [option, name], i (option)}
        <button id="pick-{i}" role="option" aria-selected={option === value} class="choice" onclick={() => pick(option)}
          >{name}{#if option === value}<Check class="size-5 shrink-0" />{/if}</button
        >
      {:else}<p class="px-4 py-3 text-white/60" role="status">{t('No result for “{query}”.', { query: text })}</p>{/each}
    </div>
  </div>
</div>
