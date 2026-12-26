// Tells when a new version is out. Installing it stays with the software center, or the person.
import about from 'virtual:about'
import { t } from '$lib/i18n'
import { platform } from '$lib/platform'
import { getJson } from '$lib/utils/http'
import { load, write } from '$lib/utils/storage'
import { newerVersion } from '$lib/utils/version'
import { app, toast } from './app.svelte'

const LATEST = 'https://api.github.com/repos/swaiku/poplaxy/releases/latest'
const TOLD = 'update' // the version already announced: once is enough, About keeps showing it

/** Version that can be installed, empty when there is none. */
export const update = $state({ version: '' })

export async function checkUpdate() {
  if (!platform.nativePlayer || !app.prefs.updates) return
  try {
    update.version = newerVersion((await getJson<{ tag_name?: unknown }>(LATEST)).tag_name, about.version)
  } catch {
    return // offline, or GitHub does not answer: next time
  }
  if (!update.version || load(TOLD, '') === update.version) return
  write(TOLD, update.version)
  toast(t('Version {version} is available: see Settings, About.', { version: update.version }), 'info')
}
