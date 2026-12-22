<script lang="ts">
  let { name, value }: { name: 'IMDb' | 'Rotten Tomatoes' | 'Metacritic'; value: string } = $props()
  const COLORS = { IMDb: 'bg-[#f5c518] text-black', 'Rotten Tomatoes': 'bg-[#fa320a] text-white', Metacritic: 'bg-white text-black' }
</script>

<span class="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-white"
  ><span class="rounded-sm px-1 text-xs font-extrabold {COLORS[name]}">{name}</span>{value}</span
>
