import { platform } from '$lib/platform'
import { t } from '$lib/i18n'
import type { Addon, Manifest, Screen } from '$lib/types'
import { getJson } from '$lib/utils/http'
import { collect, readBackup, replace } from '$lib/utils/backup'
import { GUEST } from '$lib/utils/profiles'
import { addonBase } from '$lib/utils/protocol'
import { app, save, setPref, tell, toast } from './app.svelte'
import { KITSU } from './defaults'
import { addProfile, clearHistory, removeProfile, updateProfile } from './profiles.svelte'
import { forgetKnown } from './simkl.svelte'

type Active = Addon & { manifest: Manifest }

// Disabled addons stay installed but are not contacted, except once for their name.
const enabled = () => app.addons.filter((a) => !a.off)
/** Enabled addons whose manifest is known. */
export const active = () => enabled().filter((a): a is Active => !!a.manifest)

const saveAddons = () => save('addons', app.addons)

// The cached manifests show the home page right away, then get refreshed.
export async function refreshAddons() {
  await Promise.all(
    app.addons
      .filter((a) => !a.off || !a.manifest)
      .map(async ({ base }) => {
        const manifest = await getJson<Manifest>(`${base}/manifest.json`).catch(() => null)
        const a = app.addons.find((x) => x.base === base)
        if (manifest && a && JSON.stringify(manifest) !== JSON.stringify(a.manifest)) a.manifest = manifest
      }),
  )
  app.ready = true
  saveAddons()
  if (!active().length) toast(t('No addon can be reached. Check the connection.'))
}

/** `old`: addon whose new address is `input`, since its settings are written in it. */
export async function addAddon(input: string, old?: Addon) {
  const base = addonBase(input)
  if (base !== old?.base && app.addons.some((a) => a.base === base)) throw new Error('This addon is already installed')
  const manifest = await getJson<Manifest>(`${base}/manifest.json`)
  if (!manifest?.id || !Array.isArray(manifest.resources)) throw new Error('This is not a valid Stremio addon')
  if (old?.manifest && old.manifest.id !== manifest.id)
    throw new Error(t('This address belongs to {name}, not to {old}', { name: manifest.name, old: old.manifest.name }))
  if (old) updateAddon(old.base, { base, manifest })
  else install(base, manifest)
  return manifest.name
}

function install(base: string, manifest: Manifest) {
  if (!app.addons.some((a) => a.base === base)) app.addons.push({ base, manifest })
  saveAddons()
  tell('install', base, manifest)
}

export function updateAddon(base: string, patch: Partial<Addon>) {
  const a = app.addons.find((x) => x.base === base)
  if (a) Object.assign(a, patch)
  saveAddons()
  tell('updateAddon', base, patch)
}

export function removeAddon(base: string) {
  app.addons = app.addons.filter((a) => a.base !== base)
  saveAddons()
  tell('removeAddon', base)
}

/** Shows or hides a tab of the menu. Anime Kitsu goes with the one of anime. */
export function toggleTab(tab: Screen) {
  const hidden = app.prefs.hiddenTabs ?? []
  const on = hidden.includes(tab)
  setPref('hiddenTabs', on ? hidden.filter((x) => x !== tab) : [...hidden, tab])
  if (tab !== 'anime') return
  if (app.addons.some((a) => a.base === KITSU)) updateAddon(KITSU, { off: !on })
  else if (on) addAddon(KITSU).catch(() => {}) // the tab also works without it
}

/** Replaces everything with the content of a backup, then starts again. False when nothing was changed. */
export function restore(file: string) {
  const saved = readBackup(file)
  if (!saved) return false
  try {
    replace(localStorage, saved)
  } catch {
    return false
  }
  forgetKnown()
  sessionStorage.removeItem(GUEST)
  setTimeout(() => location.reload()) // after the answer to a phone
  return true
}

// TV side of the phone settings: called by MainActivity.kt.
const commands = {
  read() {},
  setPref,
  addProfile,
  updateProfile,
  removeProfile,
  clearHistory,
  install,
  updateAddon,
  removeAddon,
} as unknown as Record<string, (...args: unknown[]) => void>
if (platform.phoneSetup) {
  window.settings = (name, ...args) => {
    if (name === 'backup') return collect(localStorage)
    if (name === 'restore') return restore(String(args[0]))
    if (Object.hasOwn(commands, name)) commands[name](...args)
    return $state.snapshot({ addons: app.addons, prefs: app.prefs, profiles: app.profiles, profile: app.profile, together: app.together }) // a proxy would send its lists as objects
  }
}
