<script lang="ts">
  import { encode } from 'uqr'
  import { t } from '$lib/i18n'
  import { phoneAddress } from '$lib/platform'

  const address = phoneAddress()
  const qr = address ? encode(address, { border: 4 }) : undefined
</script>

<div>
  <h2 class="text-lg font-bold">{t('Set up from a phone')}</h2>
  <p class="text-sm text-white/60">
    {t('Scan this code with a phone on the same Wi-Fi. It gives access to the settings until Poplaxy is closed.')}
  </p>
</div>
{#if qr}
  <svg
    class="size-72 rounded-box"
    viewBox="0 0 {qr.size} {qr.size}"
    shape-rendering="crispEdges"
    role="img"
    aria-label={t('QR code to {address}', { address })}
  >
    <rect width="100%" height="100%" fill="#fff" />
    <path d={qr.data.flatMap((line, y) => line.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')} />
  </svg>
  <p class="text-sm text-white/60">{t('Or open this address:')} <span class="font-semibold text-white">{address}</span></p>
{:else}
  <p>{t('The TV is not connected to a local network.')}</p>
{/if}
