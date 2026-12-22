import type { Chapter, Segment, SegmentType, TimelinePart } from '$lib/types'

// Chapter names found in files, in English and French.
const CHAPTERS: [SegmentType, RegExp][] = [
  ['intro', /^(intro|opening|op|g[ée]n[ée]rique( de d[ée]but)?)\b/i],
  ['recap', /^(recap|previously|r[ée]sum[ée])/i],
  ['credits', /^(credits?|end credits|ending|ed|outro|g[ée]n[ée]rique de fin)\b/i],
]

// Named chapters of the file are exact for this version: they win over the online database.
export function fromChapters(chapters: Chapter[]): Segment[] {
  return chapters.flatMap((c, i) => {
    // The French name for the credits also matches the intro: the credits are tested first.
    const type = [...CHAPTERS].reverse().find(([, re]) => re.test(c.title ?? ''))?.[0]
    return type ? [{ type, start: c.time, end: chapters[i + 1]?.time ?? null }] : []
  })
}

type IntroDB = Partial<Record<SegmentType, { start_ms?: number | null; end_ms?: number | null }[]>>

export const fromTheIntroDB = (data: IntroDB | null): Segment[] =>
  (['intro', 'recap', 'credits'] as const).flatMap((type) =>
    (data?.[type] ?? []).map((s) => ({ type, start: (s.start_ms ?? 0) / 1000, end: s.end_ms == null ? null : s.end_ms / 1000 })),
  )

export function mergeSegments(chapters: Chapter[], online: Segment[]) {
  const own = fromChapters(chapters)
  return [...own, ...online.filter((s) => !own.some((o) => o.type === s.type))]
}

const END_CREDITS = 30 // seconds
const LONG_ENOUGH = 120

// Series without a mark for the credits: they are assumed to fill the last seconds, so that the next episode is offered.
export const withEndCredits = (segments: Segment[], dur: number): Segment[] =>
  dur <= LONG_ENOUGH || segments.some((s) => s.type === 'credits')
    ? segments
    : [...segments, { type: 'credits', start: dur - END_CREDITS, end: null }]

const MIN_GAP = 15 // shorter gaps stay without a name
const SAME_CUT = 0.5 // cuts closer than this are the same one

// Name of a gap between the marks: what comes before the intro, what follows the credits, otherwise the movie itself.
function gapName(from: number, to: number, segments: Segment[], body: string) {
  if (!segments.length || to - from < MIN_GAP) return ''
  if (segments.some((s) => s.type === 'credits' && s.end != null && s.end <= from + 1)) return 'End'
  return segments.some((s) => s.type !== 'credits' && s.start >= to - 1) ? 'Start' : body
}

// Cuts the timeline at chapters and marks. Each part keeps the type of the mark that covers it.
export function splitTimeline(dur: number, chapters: Chapter[], segments: Segment[], body = 'Movie'): TimelinePart[] {
  if (!(dur > 0)) return [{ from: 0, to: 1, type: '', title: '' }]
  const cuts = [0, dur, ...chapters.map((c) => c.time), ...segments.flatMap((s) => [s.start, s.end ?? dur])]
    .filter((t) => t >= 0 && t <= dur)
    .sort((a, b) => a - b)
    .filter((t, i, all) => i === 0 || t - all[i - 1] > SAME_CUT)
  const ends = [...cuts.slice(1, -1), dur]
  return ends.map((to, i) => {
    const middle = (cuts[i] + to) / 2
    const type = segments.find((s) => middle >= s.start && middle < (s.end ?? dur))?.type ?? ''
    const title = chapters.findLast((c) => c.time <= middle)?.title ?? ''
    return { from: cuts[i], to, type, title: title || (type || cuts.length < 3 ? '' : gapName(cuts[i], to, segments, body)) }
  })
}
