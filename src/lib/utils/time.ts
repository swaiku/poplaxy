/** "04:05", "1:02:03" */
export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const mm = String(Math.floor(s / 60) % 60).padStart(2, '0')
  return `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${mm}:${String(s % 60).padStart(2, '0')}`
}
