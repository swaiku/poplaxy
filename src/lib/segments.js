const CHAPTERS = [['intro', /^(intro|opening|op|g[ée]n[ée]rique( de d[ée]but)?)\b/i], ['recap', /^(recap|previously|r[ée]sum[ée])/i], ['credits', /^(credits?|end credits|ending|ed|outro|g[ée]n[ée]rique de fin)\b/i]]

// Les chapitres nommés du fichier sont exacts pour cette version : ils passent avant la base en ligne.
export function fromChapters(chapters) {
  return chapters.flatMap((c, i) => {
    // « Générique de fin » correspondrait aussi à l'intro : on teste le générique de fin d'abord.
    const type = [...CHAPTERS].reverse().find(([, re]) => re.test(c.title ?? ''))?.[0]
    return type ? [{ type, start: c.time, end: chapters[i + 1]?.time ?? null }] : []
  })
}

export const fromTheIntroDB = (data) =>
  ['intro', 'recap', 'credits'].flatMap((type) =>
    (data?.[type] ?? []).map((s) => ({ type, start: (s.start_ms ?? 0) / 1000, end: s.end_ms == null ? null : s.end_ms / 1000 })))

export const mergeSegments = (chapters, online) => {
  const own = fromChapters(chapters)
  return [...own, ...online.filter((s) => !own.some((o) => o.type === s.type))]
}

// Découpe la barre de lecture aux chapitres et aux repères. Chaque tronçon garde le type du repère qui le couvre.
export function splitTimeline(dur, chapters, segments) {
  if (!(dur > 0)) return [{ from: 0, to: 1, type: '', title: '' }]
  const cuts = [0, dur, ...chapters.map((c) => c.time), ...segments.flatMap((s) => [s.start, s.end ?? dur])]
    .filter((t) => t >= 0 && t <= dur)
    .sort((a, b) => a - b)
    .filter((t, i, all) => i === 0 || t - all[i - 1] > 0.5)
  if (cuts.at(-1) !== dur) cuts[cuts.length - 1] = dur
  return cuts.slice(1).map((to, i) => {
    const middle = (cuts[i] + to) / 2
    return {
      from: cuts[i],
      to,
      type: segments.find((s) => middle >= s.start && middle < (s.end ?? dur))?.type ?? '',
      title: chapters.findLast((c) => c.time <= middle)?.title ?? '',
    }
  })
}
