// Tells when a new version is out. Installing it stays with the software center, or the person.
import about from 'virtual:about'
import { platform } from '$lib/platform'
import { getJson } from '$lib/utils/http'
import { readNotes, type Notes } from '$lib/utils/notes'
import { load, write } from '$lib/utils/storage'
import { newerVersion } from '$lib/utils/version'
import { app } from './app.svelte'

const LATEST = 'https://api.github.com/repos/swaiku/poplaxy/releases/latest'
const TOLD = 'update' // the last version that was ignored or looked at: About keeps showing it

/** `version`: the one that can be installed, empty when there is none. `offered`: the dialog has not been answered yet. */
export const update = $state<{ version: string; notes: Notes[]; offered: boolean }>({ version: '', notes: [], offered: false })

export async function checkUpdate() {
  if (!platform.nativePlayer || !app.prefs.updates) return
  try {
    const latest = await getJson<{ tag_name?: unknown; body?: unknown }>(LATEST)
    update.version = newerVersion(latest.tag_name, about.version)
    update.notes = readNotes(String(latest.body ?? ''))
  } catch {
    return // offline, or GitHub does not answer: next time
  }
  update.offered = !!update.version && load(TOLD, '') !== update.version
}

/** Not offered again until the next version. */
export function ignoreUpdate() {
  update.offered = false
  write(TOLD, update.version)
}
