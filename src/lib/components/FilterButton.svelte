<script lang="ts">
  // Shows what is chosen, and opens a Picker.
  import { ChevronDown } from '@lucide/svelte'
  interface Props {
    id: string
    /** What it filters. */
    name: string
    label: string
    /** Something else than the default is chosen. */
    on: boolean
    open: boolean
    onclick: () => void
  }
  let { id, name, label, on, open, onclick }: Props = $props()
</script>

<button
  {id}
  class="btn btn-sm {on ? 'btn-primary' : ''}"
  aria-haspopup="listbox"
  aria-expanded={open}
  aria-label="{name}, {label}"
  {onclick}>{label}<ChevronDown class="size-4 opacity-60" /></button
>
