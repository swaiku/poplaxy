<script lang="ts">
  let { on }: { on: boolean } = $props()
</script>

<span class="flex h-7 w-12 shrink-0 rounded-full p-1 {on ? 'justify-end bg-accent' : 'bg-current/25'}"
  ><span class="size-5 rounded-full {on ? 'bg-accent-content' : 'bg-white'}"></span></span
>
