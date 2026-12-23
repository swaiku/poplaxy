<script lang="ts" generics="T extends { key: string; label: string }">
  // List to put in order: a line is picked up with OK then moved with the arrows, or dragged by its handle.
  import { ArrowUp, GripVertical } from '@lucide/svelte'
  import { onMount, tick, type Snippet } from 'svelte'
  import { t } from '$lib/i18n'
  import { phone } from '$lib/platform'
  import { closeFirst } from '$lib/state/navigation'
  import { focus } from '$lib/utils/remote'

  interface Props {
    id: string
    items: T[]
    onsort: (keys: string[]) => void
    /** Under the name. */
    detail?: (item: T) => string
    /** Buttons at the end of a line. */
    actions?: Snippet<[item: T, i: number]>
    /** Last lines. */
    children?: Snippet
  }
  let { id, items, onsort, detail, actions, children }: Props = $props()

  let list = $state<HTMLElement>()
  let held = $state<string | null>(null) // line being moved

  function move(key: string, to: number) {
    const rest = items.map((x) => x.key).filter((k) => k !== key)
    if (to < 0 || to > rest.length || items[to].key === key) return
    onsort(rest.toSpliced(to, 0, key))
  }
  function press(e: KeyboardEvent, i: number) {
    if (!held || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') return (held = null)
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    const to = Math.min(Math.max(e.key === 'ArrowUp' ? i - 1 : i + 1, 0), items.length - 1)
    move(held, to)
    tick().then(() => focus(document.getElementById(`${id}-${to}`)))
  }
  function drag(e: PointerEvent) {
    if (!held || !list) return
    const to = [...list.children].findIndex((li) => e.clientY < li.getBoundingClientRect().bottom)
    move(held, to < 0 ? items.length - 1 : to)
  }
  // Going back first drops the held line.
  onMount(() =>
    closeFirst(() => {
      const holding = !!held
      held = null
      return holding
    }),
  )
</script>

<div class="shrink-0 overflow-hidden rounded-box border border-white/10 bg-base-200">
  <!-- No key: the lines stay in place and only their text changes, so the focus and the drag are never lost. -->
  <ol bind:this={list} class="rows">
    {#each items as item, i}
      <li class="flex items-center gap-2 border-b border-white/10 p-2 last:border-0 {held === item.key ? 'bg-white/25!' : ''}">
        <!-- Outside the button: Firefox does not send gestures to the content of a button. -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <span
          class="cursor-grab touch-none p-3"
          onpointerdown={(e) => {
            e.preventDefault()
            e.currentTarget.setPointerCapture(e.pointerId)
            held = item.key
          }}
          onpointermove={drag}
          onpointerup={() => (held = null)}
          onpointercancel={() => (held = null)}><GripVertical class="size-5 opacity-60" /></span
        >
        {#snippet name()}
          <span class="w-6 shrink-0 tabular-nums opacity-60">{i + 1}</span>
          <span class="min-w-0"
            ><span class="block truncate font-semibold">{item.label}</span>{#if detail}<span
                class="block truncate text-xs font-normal opacity-60">{detail(item)}</span
              >{/if}</span
          >
        {/snippet}
        {#if phone}
          <span class="flex min-w-0 flex-1 items-center gap-2">{@render name()}</span>
          {#if i}<button
              id="{id}-up-{i}"
              class="btn btn-ghost btn-square size-12"
              aria-label={t('Move {name} up', { name: item.label })}
              onclick={() => move(item.key, i - 1)}><ArrowUp class="size-5" /></button
            >{/if}
        {:else}
          <button
            id="{id}-{i}"
            class="plain flex min-h-10 min-w-0 flex-1 items-center gap-3 px-2"
            aria-pressed={held === item.key}
            aria-label={t('{name}, priority {place}, move', { name: item.label, place: i + 1 })}
            onclick={(e) => e.detail || (held = held ? null : item.key)}
            onkeydown={(e) => press(e, i)}>{@render name()}</button
          >
        {/if}
        {@render actions?.(item, i)}
      </li>
    {/each}
  </ol>
  {#if children}<div class="rows border-white/10 {items.length ? 'border-t' : ''}">{@render children()}</div>{/if}
</div>
{#if items.length > 1}
  <p class="-mt-3 text-sm text-white/60" role="status">
    {phone
      ? t('Drag a line by its handle, or move it up with the arrow.')
      : held
        ? t('Up and down to move, OK to drop.')
        : t('OK on a line to move it, or drag it by its handle.')}
  </p>
{/if}
