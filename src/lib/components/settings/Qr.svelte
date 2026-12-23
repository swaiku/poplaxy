<script lang="ts">
  import { encode } from 'uqr'
  let { text, label }: { text: string; label: string } = $props()
  const qr = $derived(encode(text, { border: 4 }))
</script>

<svg class="size-72 max-w-full rounded-box" viewBox="0 0 {qr.size} {qr.size}" shape-rendering="crispEdges" role="img" aria-label={label}>
  <rect width="100%" height="100%" fill="#fff" />
  <path d={qr.data.flatMap((line, y) => line.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')} />
</svg>
