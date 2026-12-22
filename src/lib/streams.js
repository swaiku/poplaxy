const RES = [[/\b(2160p?|4k|uhd)\b/i, 2160], [/\b1440p?\b/i, 1440], [/\b(1080[pi]?|fhd)\b/i, 1080], [/\b720p?\b/i, 720], [/\b(576|480|360)p?\b/i, 480]]
const CAM = /\b(cam|camrip|hdcam|telesync|hdts|ts-?rip)\b/i

// Seuls les liens directs sont lisibles : pas de page externe ni d'autre type de source.
export const isPlayable = (s) => /^https?:\/\//i.test(s?.url ?? '')

export function score(stream, maxHeight) {
  const text = [stream.name, stream.title, stream.description, stream.behaviorHints?.filename].filter(Boolean).join(' ')
  if (CAM.test(text)) return -1
  const res = RES.find(([re]) => re.test(text))?.[1] ?? 600
  return res > maxHeight ? 1 : res
}

// Meilleure définition affichable d'abord ; à égalité, l'ordre de l'extension est gardé (tri stable).
export const rank = (streams, maxHeight) =>
  streams.filter(isPlayable).sort((a, b) => score(b, maxHeight) - score(a, maxHeight))

const text = (s) => [s.name, s.title, s.description, s.behaviorHints?.filename].filter(Boolean).join('\n')

/** L'essentiel d'une source, lisible d'un coup d'œil. */
export function describe(s) {
  const all = text(s)
  const res = RES.find(([re]) => re.test(all))?.[1]
  const size = all.match(/(\d+(?:[.,]\d+)?)\s?([GM])i?[Bo]\b/i)
  const tags = [
    res && (res === 2160 ? '4K' : `${res}p`),
    /\b(dolby.?vision|dovi|dv)\b/i.test(all) && 'Dolby Vision',
    /\bhdr(10)?\b/i.test(all) && 'HDR',
    /\b(hevc|[hx]\.?265)\b/i.test(all) && 'HEVC',
    /\bav1\b/i.test(all) && 'AV1',
    size && `${size[1].replace('.', ',')} ${size[2].toUpperCase()}o`,
  ].filter(Boolean)
  const lines = [s.behaviorHints?.filename, ...(s.title ?? s.description ?? '').split('\n'), s.name]
  return { tags, addon: s.addon ?? '', detail: lines.map((l) => l?.trim()).find(Boolean) ?? '' }
}

// Ce qu'on retient d'une source : jamais son adresse, qui expire et peut contenir une clé personnelle.
export const remember = (s) => ({ addon: s.addon, name: s.name, title: s.title ?? s.description, group: s.behaviorHints?.bingeGroup })

/** La source déjà utilisée si elle existe encore, puis la même version (épisode suivant), sinon la meilleure. */
export const pick = (streams, last) =>
  (last && (streams.find((s) => s.addon === last.addon && s.name === last.name && (s.title ?? s.description) === last.title)
    ?? streams.find((s) => last.group && s.addon === last.addon && s.behaviorHints?.bingeGroup === last.group)))
  || streams[0]
