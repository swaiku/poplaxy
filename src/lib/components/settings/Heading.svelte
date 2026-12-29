<script lang="ts">
  let { title, hint }: { title: string; hint?: string } = $props()
</script>

<div>
  <h2 class="text-lg font-bold">{title}</h2>
  {#if hint}<p class="text-sm text-faint">{hint}</p>{/if}
</div>
