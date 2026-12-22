<script lang="ts">
  import { Check } from '@lucide/svelte'
  interface Props {
    label: string
    checked: boolean
    /** Shown on the right when the choice is not checked. */
    more?: string | number
    onclick: () => void
  }
  let { label, checked, more, onclick }: Props = $props()
</script>

<button role="menuitemradio" id="choice-{label}" aria-checked={checked} class="choice" {onclick}
  ><span class="first-letter:uppercase block">{label}</span>{#if checked}<Check class="size-4" />{:else if more}<span
      class="text-xs opacity-50">{more}</span
    >{/if}</button
>
