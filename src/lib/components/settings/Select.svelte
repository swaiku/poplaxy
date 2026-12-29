<script lang="ts" generics="T extends string">
  // Drop-down list drawn by the page: the arrows of a remote do not reach the native ones. A phone keeps its own.
  import { Check, ChevronDown } from '@lucide/svelte'
  import { onDestroy, tick } from 'svelte'
  import { phone } from '$lib/platform'
  import { closeFirst } from '$lib/state/navigation'
  import { focus, usingMouse } from '$lib/utils/remote'

  interface Props {
    id: string
    label: string
    hint?: string
    options: readonly (readonly [value: T, label: string])[]
    value: T | undefined
    /** Shown when the value is not one of the options. */
    other?: string
    onchange: (value: T) => void
  }
  let { id, label, hint, options, value, other = '', onchange }: Props = $props()
  const name = $derived(options.find(([v]) => v === value)?.[1] ?? other)

  let button = $state<HTMLElement>()
  let list = $state<HTMLElement>()
  let forget: (() => void) | undefined // while it is open, going back closes it

  let open = $state(false)
  async function show() {
    open = true
    forget = closeFirst(() => {
      close()
      return true
    })
    await tick()
    focus(list?.querySelector<HTMLElement>('[aria-selected="true"]') ?? list?.querySelector('button'))
  }
  function close() {
    open = false
    forget?.()
    if (usingMouse()) button?.focus({ preventScroll: true })
    else focus(button)
  }
  onDestroy(() => forget?.())
</script>

{#snippet text()}
  <span class="block text-base font-semibold">{label}</span>
  {#if hint}<span class="block text-sm font-normal opacity-60">{hint}</span>{/if}
{/snippet}

{#if phone}
  <div class="flex items-center justify-between gap-4">
    <label for={id} class="px-3 py-2">{@render text()}</label>
    <select {id} class="select w-1/2 shrink-0" {value} onchange={(e) => onchange(e.currentTarget.value as T)}>
      {#if name === other}<option {value} disabled>{other}</option>{/if}
      {#each options as [v, option] (v)}<option value={v}>{option}</option>{/each}
    </select>
  </div>
{:else}
  <div class="relative">
    <!-- The whole line, so that the arrows of a remote never miss it. -->
    <button
      bind:this={button}
      {id}
      class="plain flex w-full items-center justify-between gap-4 px-3 py-2"
      aria-haspopup="listbox"
      aria-expanded={open}
      onclick={show}
    >
      <span>{@render text()}</span>
      <span class="flex w-60 shrink-0 items-center justify-between gap-2 rounded-field bg-current/10 px-4 py-2 narrow:w-1/2"
        ><span class="truncate">{name}</span><ChevronDown class="size-4 shrink-0 opacity-60" /></span
      >
    </button>
    {#if open}
      <button tabindex="-1" class="fixed inset-0 z-40 cursor-default" aria-label={label} onclick={close}></button>
      <div
        bind:this={list}
        data-modal
        role="listbox"
        aria-label={label}
        class="absolute top-full right-3 z-50 mt-1 w-60 rounded-2xl border border-white/15 bg-base-300 p-1.5 shadow-xl narrow:w-1/2"
      >
        {#each options as [v, option] (v)}
          <button
            id="{id}-{v}"
            role="option"
            aria-selected={v === value}
            class="choice"
            onclick={() => {
              close()
              onchange(v)
            }}
            >{option}{#if v === value}<Check class="size-4 shrink-0" />{/if}</button
          >
        {/each}
      </div>
    {/if}
  </div>
{/if}
