<script lang="ts">
  // The box of a service. Always in this order: its name and its state, what it brings, then the buttons on the left.
  import type { Snippet } from 'svelte'
  interface Props {
    title: string
    logo?: { src: string; alt: string; class?: string }
    hint: string
    /** At the end of the first line: a word, or a switch. */
    state?: Snippet
    children?: Snippet
    credit?: string
  }
  let { title, logo, hint, state, children, credit }: Props = $props()
</script>

<section class="flex flex-col gap-3 rounded-box border border-white/10 bg-base-200 p-5">
  <div class="flex min-h-8 items-center gap-3">
    {#if logo}<img src={logo.src} alt={logo.alt} class={logo.class ?? 'h-3.5'} />{/if}
    <h2 class="text-lg font-bold">{title}</h2>
    <div class="ml-auto empty:hidden">{@render state?.()}</div>
  </div>
  <p class="text-sm text-faint">{hint}</p>
  {@render children?.()}
  {#if credit}<p class="text-xs text-faint">{credit}</p>{/if}
</section>
