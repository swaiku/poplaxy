<script lang="ts" generics="T extends string | undefined">
  // One choice among many, in large buttons over the page. To be placed outside of .vt-content, or the menu would cover it.
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import { FADE } from '$lib/utils/motion'
  import { closeFirst } from '$lib/state/navigation'
  import { focus } from '$lib/utils/remote'

  interface Props {
    label: string
    options: readonly (readonly [value: T, label: string])[]
    value: T
    onpick: (value: T) => void
    /** After a choice, or when going back. */
    onclose: () => void
  }
  let { label, options, value, onpick, onclose }: Props = $props()
  let list: HTMLElement

  onMount(() => {
    focus(list.querySelector<HTMLElement>('[aria-selected="true"]') ?? list.querySelector('button'), true)
    return closeFirst(() => {
      onclose()
      return true
    })
  })
</script>

<div data-modal class="fixed inset-0 z-20 flex items-center justify-center p-(--gutter)" transition:fade={{ duration: FADE.quick }}>
  <button tabindex="-1" class="absolute inset-0 cursor-default bg-black/70" aria-hidden="true" onclick={onclose}></button>
  <div class="relative flex max-h-full w-full max-w-4xl flex-col gap-4 rounded-3xl border border-white/10 bg-base-200 p-6">
    <h2 class="text-lg font-bold">{label}</h2>
    <div
      bind:this={list}
      role="listbox"
      aria-label={label}
      class="scroller -m-2 grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2 p-2"
    >
      {#each options as [option, name], i (option)}
        <button
          id="pick-{i}"
          role="option"
          aria-selected={option === value}
          class="btn btn-lg {option === value ? 'btn-primary' : ''}"
          onclick={() => {
            onpick(option)
            onclose()
          }}>{name}</button
        >
      {/each}
    </div>
  </div>
</div>
