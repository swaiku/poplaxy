<script lang="ts">
  import { QrCode } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { letPhones, phoneAddress } from '$lib/platform'
  import { app } from '$lib/state/app.svelte'
  import { receiver } from '$lib/state/receiver.svelte'
  import Group from './Group.svelte'
  import { showQr } from './QrDialog.svelte'
  import Toggle from './Toggle.svelte'

  let address = $state(phoneAddress())
  const on = $derived(address !== undefined)
  function toggle() {
    letPhones(!on)
    address = phoneAddress()
  }
</script>

<Group>
  <Toggle
    id="castable"
    on={!!app.prefs.castable}
    label={t('Play from a phone')}
    hint={t(
      'A phone with Poplaxy on the same Wi-Fi can play its videos here, once you accept it on this screen. Only while Poplaxy is open. Turning this off forgets the phones.',
    )}
    onclick={() => receiver.allow(!app.prefs.castable)}
  />
  <Toggle
    id="phone-toggle"
    {on}
    label={t('Set up from a phone')}
    hint={t(
      'Opens the settings of this TV to the phones on the same Wi-Fi that scan its code. Turns off when Poplaxy closes. This is also where your data can be saved to a file, or restored.',
    )}
    onclick={toggle}
  />
</Group>
{#if address}
  <button id="phone-qr" class="btn btn-lg self-start" onclick={() => address && showQr(t('Scan with your phone'), address)}
    ><QrCode class="size-5" />{t('Show the QR code')}</button
  >
{:else if on}
  <p role="status">{t('The TV is not connected to a local network.')}</p>
{/if}
