<script lang="ts">
  import { Search, X } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { focus, keyboardOnDemand } from '$lib/utils/remote'

  interface Props {
    /** Id of the field. */
    id: string
    text: string
    busy: boolean
    placeholder: string
    onsubmit: () => void
    input?: HTMLInputElement
  }
  let { id, text = $bindable(), busy, placeholder, onsubmit, input = $bindable() }: Props = $props()
</script>

<form
  class="mx-auto flex w-full max-w-3xl shrink-0 narrow:px-(--gutter) items-center gap-3 p-1"
  role="search"
  onsubmit={(e) => {
    e.preventDefault()
    onsubmit()
  }}
>
  <label class="input input-xl flex-1 rounded-full gap-3 bg-base-200">
    {#if busy}<span class="loading loading-spinner size-6"></span>{:else}<Search class="size-6 opacity-60" />{/if}
    <input
      {id}
      data-first
      bind:this={input}
      {@attach keyboardOnDemand}
      bind:value={text}
      type="text"
      enterkeyhint="search"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      {placeholder}
      aria-label={t('Search')}
    />
  </label>
  {#if text}<button
      id="{id}-clear"
      type="button"
      class="btn btn-xl btn-circle"
      aria-label={t('Clear')}
      onclick={() => {
        text = ''
        focus(input)
      }}><X class="size-6" /></button
    >{/if}
</form>
