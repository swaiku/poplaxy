<script lang="ts">
  import { t } from '$lib/i18n'
  import { phoneAddress } from '$lib/platform'
  import Qr from './Qr.svelte'

  const address = phoneAddress()
</script>

<!-- Nothing to press here, but the remote has to stop on it: it would otherwise never come into view. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div tabindex="0" class="-m-4 flex flex-col gap-4 rounded-box p-4 outline-2 outline-transparent focus:outline-white/60">
  <div>
    <h2 class="text-lg font-bold">{t('Set up from a phone')}</h2>
    <p class="text-sm text-white/60">
      {t('Scan this code with a phone on the same Wi-Fi. It gives access to the settings until Poplaxy is closed.')}
      {t('This is also where your data can be saved to a file, or restored.')}
    </p>
  </div>
  {#if address}
    <Qr text={address} label={t('QR code to {address}', { address })} />
    <p class="text-sm text-white/60">{t('Or open this address:')} <span class="font-semibold text-white">{address}</span></p>
  {:else}
    <p>{t('The TV is not connected to a local network.')}</p>
  {/if}
</div>
