const TIMEOUT = 12000

/** The addresses given by addons are only used when they are web addresses. */
export const isHttp = (url?: string): url is string => /^https?:\/\//i.test(url ?? '')

const LONGEST_WAIT = 5 // seconds: beyond, whoever waits for the page would rather do without
/** Seconds to wait before asking again after "too many requests", if it is worth it. The header is not always readable from a page. */
export function retryIn(answer: Response) {
  const wait = Number(answer.headers.get('Retry-After') ?? 1)
  return answer.status === 429 && wait <= LONGEST_WAIT ? wait : undefined
}

/** With a `body`, it is sent as JSON. */
export async function getJson<T>(url: string, body?: unknown): Promise<T> {
  const sent = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  const ask = () => fetch(url, { ...sent, signal: AbortSignal.timeout(TIMEOUT) })
  let r = await ask()
  const wait = retryIn(r)
  if (wait !== undefined) {
    await new Promise((done) => setTimeout(done, wait * 1000))
    r = await ask()
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}
