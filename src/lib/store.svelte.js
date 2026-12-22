import { tick } from 'svelte'
import { addonBase, resourceUrl, supports, extraNames, requiredExtras } from './protocol.js'
import { updateProgress } from './progress.js'
import { mergeResults, addRecent, plain } from './search.js'
import { fromTheIntroDB } from './segments.js'
import { pick, rank } from './streams.js'

const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value))

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) })
  if (!r.ok) throw new Error(`Réponse ${r.status}`)
  return r.json()
}

/* --- Extensions --- */

const SUBTITLES = 'https://opensubtitles-v3.strem.io'
const DEFAULTS = ['https://v3-cinemeta.strem.io', './libre', SUBTITLES]

export const app = $state({
  addons: load('addons', null) ?? DEFAULTS.map((base) => ({ base, manifest: null })),
  progress: load('progress', []),
  searches: load('searches', []),
  stack: [{ page: 'home', props: {} }],
  toast: '',
  prefs: { skip: true, volume: 100, sub: null, audio: null, ...load('prefs', {}) },
  started: false,
  ready: false,
})

// Premier lancement : attendre tous les manifestes, sinon les rangées changent d'ordre sous le focus.
app.ready = app.addons.every((a) => a.manifest || a.base === SUBTITLES)

export function setPref(key, value) {
  app.prefs[key] = value
  save('prefs', app.prefs)
}

// Installations d'avant les sous-titres : ajoutés une seule fois, ils peuvent être retirés ensuite.
if (!app.prefs.subtitlesAdded) {
  if (!app.addons.some((a) => a.base === SUBTITLES)) app.addons.push({ base: SUBTITLES, manifest: null })
  setPref('subtitlesAdded', true)
}

const saveAddons = () => save('addons', app.addons)

// Les manifestes en cache affichent l'accueil tout de suite, puis sont rafraîchis.
export async function refreshAddons() {
  await Promise.all(app.addons.map(async ({ base }) => {
    const manifest = await getJson(`${base}/manifest.json`).catch(() => null)
    const a = app.addons.find((x) => x.base === base)
    if (manifest && a && JSON.stringify(manifest) !== JSON.stringify(a.manifest)) a.manifest = manifest
  }))
  app.ready = true
  saveAddons()
  if (app.addons.every((a) => !a.manifest)) toast('Aucune extension joignable. Vérifie la connexion.')
}

export async function addAddon(input) {
  const base = addonBase(input)
  if (app.addons.some((a) => a.base === base)) throw new Error('Cette extension est déjà installée')
  const manifest = await getJson(`${base}/manifest.json`)
  if (!manifest?.id || !Array.isArray(manifest.resources)) throw new Error("Ce n'est pas une extension Stremio valide")
  app.addons.push({ base, manifest })
  saveAddons()
  return manifest.name
}

export function removeAddon(base) {
  app.addons = app.addons.filter((a) => a.base !== base)
  saveAddons()
}

/* --- Contenu --- */

const TYPES = { movie: 'Films', series: 'Séries' }
const NAMES = { Popular: 'Populaires', New: 'Nouveautés', Featured: 'À la une' }

// Catalogues affichables avec exactement les paramètres donnés (aucun, search ou genre).
export function catalogs(type, extra) {
  const given = Object.keys(extra ?? {})
  return app.addons.flatMap(({ base, manifest }) =>
    (manifest?.catalogs ?? [])
      .filter((c) => (type ? c.type === type : TYPES[c.type]) && requiredExtras(c).every((r) => given.includes(r)) && given.every((g) => extraNames(c).includes(g)))
      .map((c) => ({ searchable: extraNames(c).includes('search'), key: `${base}|${c.type}|${c.id}`, title: c.name === manifest.name ? c.name : `${NAMES[c.name] ?? c.name ?? manifest.name} · ${TYPES[c.type]}`, url: resourceUrl(base, 'catalog', c.type, c.id, extra) })),
  )
}

export const genres = (type) => [
  ...new Set(app.addons.flatMap((a) => a.manifest?.catalogs ?? []).filter((c) => c.type === type && c.id === 'top').flatMap((c) => c.extra?.find((e) => e.name === 'genre')?.options ?? c.genres ?? [])),
]

const cache = new Map()
export function fetchCatalog(url) {
  if (!cache.has(url)) {
    const p = getJson(url).then((r) => r.metas ?? [])
    p.catch(() => cache.delete(url))
    cache.set(url, p)
  }
  return cache.get(url)
}

export async function search(query) {
  const own = catalogs().filter((c) => !c.searchable).map((c) => fetchCatalog(c.url).then((list) => list.filter((m) => plain(m.name).includes(plain(query)))))
  const found = await Promise.allSettled([...catalogs(undefined, { search: query }).map((c) => fetchCatalog(c.url)), ...own])
  if (found.length && found.every((r) => r.status === 'rejected')) throw new Error('Recherche impossible, vérifie la connexion')
  return mergeResults(found.map((r) => r.value ?? []), query)
}

export function setRecent(query) {
  app.searches = query ? addRecent(app.searches, query) : []
  save('searches', app.searches)
}

export async function fetchMeta(type, id) {
  for (const { base, manifest } of app.addons) {
    if (!manifest || !supports(manifest, 'meta', type, id)) continue
    const r = await getJson(resourceUrl(base, 'meta', type, id)).catch(() => null)
    if (r?.meta) return r.meta
  }
  return null
}

export async function fetchStreams(type, id) {
  const from = app.addons.filter((a) => a.manifest && supports(a.manifest, 'stream', type, id))
  const lists = await Promise.all(from.map(({ base, manifest }) =>
    getJson(resourceUrl(base, 'stream', type, id)).then((r) => (r.streams ?? []).map((s) => ({ ...s, addon: manifest.name })), () => []),
  ))
  const all = lists.flat()
  // shortcut: sur Android TV l'interface est rendue en 1080p même sur une TV 4K, ajouter un réglage de qualité pour préférer la 4K
  const streams = rank(all, Math.round(screen.height * devicePixelRatio))
  return { streams, skipped: all.length - streams.length, asked: from.length }
}

/* --- Navigation --- */

// Le navigateur anime le passage entre les deux états (voir « Changement de page » dans app.css).
function animate(kind, change) {
  // Pas de capture d'écran animée autour du lecteur : la vidéo est derrière la page.
  if (kind === 'none' || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  document.documentElement.dataset.nav = kind
  document.startViewTransition(() => {
    change()
    return tick()
  })
}

export const push = (page, props = {}) => {
  const from = app.stack.at(-1)
  from.focus = document.activeElement
  animate(page === 'player' ? 'none' : 'forward', () => app.stack.at(-1) === from && app.stack.push({ page, props }))
}

export const openTab = (page, props = {}) => animate('tab', () => (app.stack = [{ page, props }]))

export function back() {
  const top = app.stack.at(-1)
  if (top.onback?.()) return true // la page ferme d'abord son propre panneau
  if (app.stack.length > 1) {
    animate(top.page === 'player' ? 'none' : 'back', () => app.stack.length > 1 && app.stack.pop())
    return true
  }
  if (app.stack[0].page === 'home' && !app.stack[0].props.type) return false
  openTab('home')
  return true
}

let timer
export function toast(message) {
  app.toast = message
  clearTimeout(timer)
  timer = setTimeout(() => (app.toast = ''), 5000)
}

/* --- Lecture --- */

export const play = (meta, video, stream, start) => push('player', { meta, video, stream, start })

export function saveProgress(entry) {
  app.progress = updateProgress(app.progress, entry)
  save('progress', app.progress)
}

export function forget(id) {
  app.progress = app.progress.filter((e) => e.meta.id !== id)
  save('progress', app.progress)
}

// La fiche enregistrée est allégée : la complète est nécessaire pour connaître l'épisode suivant.
export async function markWatched(entry) {
  const meta = (entry.meta.type === 'series' && (await fetchMeta(entry.meta.type, entry.meta.id))) || entry.meta
  saveProgress({ meta, video: entry.video, pos: 1, dur: 1, credits: 0, source: entry.source })
}

/** Lance un titre de « Reprendre » sans passer par sa fiche. */
export async function resume(entry, start = entry.pos) {
  const [meta, { streams }] = await Promise.all([fetchMeta(entry.meta.type, entry.meta.id), fetchStreams(entry.meta.type, entry.video.id)])
  const stream = pick(streams, entry.source)
  if (!stream) return toast('Aucune source disponible pour ce titre en ce moment')
  play(meta ?? entry.meta, entry.video, stream, start)
}

export async function fetchSubtitles(type, id, stream) {
  const from = app.addons.filter((a) => a.manifest && supports(a.manifest, 'subtitles', type, id))
  const lists = await Promise.all(from.map(({ base }) => getJson(resourceUrl(base, 'subtitles', type, id)).then((r) => r.subtitles ?? [], () => [])))
  return [...(stream.subtitles ?? []), ...lists.flat()].filter((s) => /^https?:/i.test(s.url ?? ''))
}

// https://theintrodb.org : base communautaire des intros, résumés et génériques. 404 = titre inconnu.
export async function fetchSegments(meta, video) {
  const imdb = (meta.imdb_id ?? meta.id).match(/^tt\d+/)?.[0]
  if (!app.prefs.skip || !imdb) return []
  const episode = video.episode ? `&season=${video.season}&episode=${video.episode}` : ''
  return getJson(`https://api.theintrodb.org/v3/media?imdb_id=${imdb}${episode}`).then(fromTheIntroDB, () => [])
}
