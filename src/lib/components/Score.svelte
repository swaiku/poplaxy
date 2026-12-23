<script lang="ts">
  let { name, value }: { name: keyof typeof COLORS; value: string } = $props()
  const COLORS = {
    IMDb: 'bg-[#f5c518] text-black',
    'Rotten Tomatoes': 'bg-[#fa320a] text-white',
    Metacritic: 'bg-white text-black',
    Letterboxd: 'bg-[#00c030] text-black',
    MDBList: 'bg-white/20 text-white',
    Trakt: 'bg-[#ed1c24] text-white',
    TMDB: 'bg-[#01b4e4] text-black',
    RogerEbert: 'bg-white text-black',
  }
</script>

<span class="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-white"
  ><span class="rounded-sm px-1 text-xs font-extrabold {COLORS[name]}">{name}</span>{value}</span
>
