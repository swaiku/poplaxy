/** The version of a release tag when it is above the current one; empty otherwise, or when it is not a version. */
export function newerVersion(tag: unknown, current: string): string {
  const latest = /^v(\d+\.\d+\.\d+)$/.exec(String(tag))?.[1]
  return latest && latest.localeCompare(current, 'en', { numeric: true }) > 0 ? latest : ''
}
