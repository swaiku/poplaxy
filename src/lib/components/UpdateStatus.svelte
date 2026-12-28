<script lang="ts">
  // What to expect of the update, or what to do when it failed.
  import { t } from '$lib/i18n'
  import { platform } from '$lib/platform'
  import { update } from '$lib/state/update.svelte'

  const text = $derived.by(() => {
    if (update.step === 'failed')
      return t('The update could not be installed. Try again later, or get it from the address in Settings, About.')
    if (update.step === 'permissions')
      return t('This version needs new permissions. Update it from your app store, or with: flatpak update ch.jrmy.poplaxy')
    if (update.step === 'ready') return t('The new version is installed. It opens the next time Poplaxy starts.')
    return platform.phoneSetup || platform.touch ? t('Poplaxy closes to install the update. Open it again afterwards.') : ''
  })
</script>

<span role="status" class="block text-sm font-normal text-white/60 empty:hidden">{text}</span>
