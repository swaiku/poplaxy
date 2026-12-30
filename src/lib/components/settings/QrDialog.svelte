<script module lang="ts">
  /** To type instead of scanning, for something that waits until this is closed. */
  interface Code {
    text: string
    /** Where to type it. */
    hint: string
    oncancel: () => void
  }
  let shown = $state.raw<{ title: string; address: string; code?: Code }>()
  let from: Element | null = null
  /** Shows the QR code of an address in large. The page has to hold a QrDialog, outside of .vt-content. */
  export function showQr(title: string, address: string, code?: Code) {
    from = document.activeElement
    shown = { title, address, code }
  }
  /** It is of no use anymore. */
  export const hideQr = () => (shown = undefined)
</script>

<script lang="ts">
  import { X } from '@lucide/svelte'
  import { tick } from 'svelte'
  import { t } from '$lib/i18n'
  import { focus } from '$lib/utils/remote'
  import Modal from '../Modal.svelte'
  import Qr from './Qr.svelte'

  async function close() {
    const code = shown?.code
    hideQr()
    if (code) return code.oncancel()
    await tick()
    if (from instanceof HTMLElement) focus(from)
  }
</script>

{#if shown}
  {const { title, address, code } = $derived(shown)}
  <Modal label={title} onclose={close} class="max-w-fit items-center gap-3 p-6 text-center">
    <h2 class="text-xl font-bold">{title}</h2>
    <Qr text={address} label={t('QR code to {address}', { address })} />
    <p class="max-w-md text-sm break-all text-faint">{code?.hint ?? address}</p>
    {#if code}<p class="text-2xl font-bold tracking-widest">{code.text}</p>{/if}
    <button id="qr-close" data-first class="btn btn-lg" onclick={close}><X class="size-5" />{code ? t('Cancel') : t('Close')}</button>
  </Modal>
{/if}
