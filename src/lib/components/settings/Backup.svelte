<script lang="ts">
  // On the phone, it is the data of the TV: a TV has no place to keep a file.
  import { Download, Upload } from '@lucide/svelte'
  import { t } from '$lib/i18n'
  import { phone } from '$lib/platform'
  import { restore } from '$lib/state/addons.svelte'
  import { toast } from '$lib/state/app.svelte'
  import { callTv } from '$lib/state/tv'
  import { backupFile, collect, readBackup, type Saved } from '$lib/utils/backup'

  let picker: HTMLInputElement
  let busy = $state(false)
  let done = $state('')

  async function save() {
    busy = true
    done = ''
    const saved = phone ? await callTv<Saved>(phone, ['backup']) : collect(localStorage)
    busy = false
    if (!saved) return toast(t('The TV does not answer.'))
    const url = URL.createObjectURL(new Blob([backupFile(saved)], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: `poplaxy-${new Date().toISOString().slice(0, 10)}.json`,
    })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000) // iOS reads it after asking where to put it
  }

  async function bring() {
    const file = picker.files?.[0]
    if (!file) return
    const text = await file.text()
    picker.value = '' // the same file can be picked again
    const saved = readBackup(text)
    if (!saved) return toast(t('This file is not a backup of Poplaxy.'))
    if (!confirm(t('Replace all the settings, profiles, lists and progress with those of this file?'))) return
    busy = true
    done = ''
    const ok = phone ? await callTv<boolean>(phone, ['restore', text]) : restore(text)
    busy = false
    if (ok) done = t('Restored. Poplaxy restarts with this data.')
    else toast(t('The backup could not be restored. Nothing was changed.'))
  }
</script>

<div>
  <h2 class="text-lg font-bold">{t('Backup')}</h2>
  <p class="text-sm text-white/60">
    {t('Addons, settings, profiles, lists and progress in one file, to keep them safe or move them to another device.')}
  </p>
</div>
<div class="flex flex-wrap gap-3">
  <button id="backup-save" class="btn" disabled={busy} onclick={save}><Download class="size-5" />{t('Save to a file')}</button>
  <button id="backup-restore" class="btn" disabled={busy} onclick={() => picker.click()}
    ><Upload class="size-5" />{t('Restore a file')}</button
  >
  <input bind:this={picker} type="file" accept=".json,application/json" class="hidden" tabindex="-1" onchange={bring} />
</div>
{#if done}<p role="status">{done}</p>{/if}
<p class="text-sm text-white/60">{t('The file holds your keys and the private addresses of your addons: do not share it.')}</p>
