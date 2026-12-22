export const seasonOrder = (videos) =>
  videos.filter((v) => v.season > 0).sort((a, b) => a.season - b.season || (a.episode ?? a.number) - (b.episode ?? b.number))

export const nextEpisode = (meta, video, now = Date.now()) => {
  const eps = seasonOrder(meta.videos ?? [])
  const i = eps.findIndex((v) => v.id === video.id)
  const next = i >= 0 ? eps[i + 1] : undefined
  return next && !(Date.parse(next.released) > now) ? { id: next.id, season: next.season, episode: next.episode ?? next.number, name: next.name ?? next.title } : undefined
}

// Une entrée par titre. Fini : un film disparaît, une série passe à l'épisode suivant déjà diffusé.
export function updateProgress(list, { meta, video, pos, dur, source, credits = dur * 0.93 }, now = Date.now()) {
  const rest = list.filter((e) => e.meta.id !== meta.id)
  const entry = (v, p, d) => ({
    meta: { id: meta.id, type: meta.type, name: meta.name, poster: meta.poster, background: meta.background, logo: meta.logo, description: meta.description, releaseInfo: meta.releaseInfo },
    video: v, pos: p, dur: d, at: now, source,
  })
  if (!(dur > 0 && pos >= credits)) return [entry(video, pos, dur), ...rest].slice(0, 50)
  const next = nextEpisode(meta, video, now)
  return next ? [entry(next, 0, 0), ...rest].slice(0, 50) : rest
}
