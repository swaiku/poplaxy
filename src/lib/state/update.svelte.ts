// Tells when a new version is out, and has it installed where the app can do it.
import about from 'virtual:about'
import { installLatest, platform } from '$lib/platform'
import type { UpdateStep } from '$lib/types'
import { getJson } from '$lib/utils/http'
import { readNotes, type Notes } from '$lib/utils/notes'
import { load, write } from '$lib/utils/storage'
import { newerVersion } from '$lib/utils/version'
import { app } from './app.svelte'

const LATEST = 'https://api.github.com/repos/swaiku/poplaxy/releases/latest'
const TOLD = 'update' // the last version that was ignored or looked at: About keeps showing it

interface Update {
  /** The one that can be installed, empty when there is none. */
  version: string
  notes: Notes[]
  /** The dialog has not been answered yet. */
  offered: boolean
  step: UpdateStep
  percent: number
}
export const update = $state<Update>({ version: '', notes: [], offered: false, step: '', percent: 0 })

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

export function installUpdate() {
  window.__update = (step, percent) => Object.assign(update, { step, percent })
  window.__update('running', 0)
  installLatest()
}
