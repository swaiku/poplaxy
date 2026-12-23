import { phone } from '$lib/platform'
import { t } from '$lib/i18n'
import { DATA, freeColor, GUEST, keyOf, splitPrefs } from '$lib/utils/profiles'
import type { Profile } from '$lib/types'
import { app, personal, save, tell } from './app.svelte'

export const guest: Profile = { id: GUEST, name: t('Guest'), color: '#52525b', icon: 'popcorn' }
const firstOne = (): Profile => ({ id: '', name: t('Profile {number}', { number: 1 }), color: freeColor([]) })
/** There is always someone to go back to, even when no profile was added. */
export const everyone = () => (app.profiles.length ? app.profiles : [firstOne()])
/** The one in use, then those who watch along. */
export const watching = () => [app.profile, ...app.together].flatMap((id) => [...everyone(), guest].find((p) => p.id === id) ?? [])

const saveProfiles = () => save('profiles', app.profiles)

/** The new one starts with the settings in use. Returns its id. `id`: given by the phone to the TV. */
export function addProfile(id: string = Math.random().toString(36).slice(2, 10)) {
  if (!app.profiles.length) app.profiles.push(firstOne())
  const number = app.profiles.length + 1
  app.profiles.push({ id, name: t('Profile {number}', { number }), color: freeColor(app.profiles) })
  if (!phone) localStorage.setItem(keyOf('prefs', id), JSON.stringify(splitPrefs(app.prefs).own))
  saveProfiles()
  tell('addProfile', id)
  return id
}

export function updateProfile(id: string, patch: Partial<Pick<Profile, 'name' | 'color' | 'icon'>>) {
  const profile = app.profiles.find((p) => p.id === id)
  if (!profile || patch.name?.trim() === '') return
  Object.assign(profile, patch)
  saveProfiles()
  tell('updateProfile', id, patch)
}

/** Not the first one, which holds what the device had without profiles, nor those in use. */
export const canRemove = (id: string) => !!id && id !== app.profile && !app.together.includes(id)

export function removeProfile(id: string) {
  if (!canRemove(id)) return
  app.profiles = app.profiles.filter((p) => p.id !== id)
  if (!phone) for (const key of ['prefs', ...DATA]) localStorage.removeItem(keyOf(key, id))
  saveProfiles()
  tell('removeProfile', id)
}

/** `together`: those who watch along. */
export function switchProfile(id: string, together: string[] = []) {
  Object.assign(app, { profile: id, together, ...personal(id) })
  if (id === GUEST) return sessionStorage.setItem(GUEST, '1') // the next start goes back to the last profile
  sessionStorage.removeItem(GUEST)
  save('profile', id)
}
