const TIMEOUT = 12000

/** The addresses given by addons are only used when they are web addresses. */
export const isHttp = (url?: string): url is string => /^https?:\/\//i.test(url ?? '')

/** With a `body`, it is sent as JSON. */
export async function getJson<T>(url: string, body?: unknown): Promise<T> {
  const sent = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  const r = await fetch(url, { ...sent, signal: AbortSignal.timeout(TIMEOUT) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}
