const TIMEOUT = 12000

/** The addresses given by addons are only used when they are web addresses. */
export const isHttp = (url?: string): url is string => /^https?:\/\//i.test(url ?? '')

export async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}
