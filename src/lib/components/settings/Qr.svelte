<script lang="ts">
  import { encode } from 'uqr'
  let { text, label }: { text: string; label: string } = $props()
  const qr = $derived(encode(text, { border: 4 }))
</script>

<svg class="size-[min(75vw,58vh)]" viewBox="0 0 {qr.size} {qr.size}" role="img" aria-label={label}>
  <rect width="100%" height="100%" rx="2" fill="#fff" />
  <path shape-rendering="crispEdges" d={qr.data.flatMap((line, y) => line.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')} />
</svg>
