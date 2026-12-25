// Phone side of the TV settings: the commands go to PhoneServer.kt, one at a time and in order.
const TV_TIMEOUT = 8000
const RETRY = 3000
let queue = Promise.resolve()
let sent = 0

/** `onanswer` gets the settings of the TV, or nothing when it does not answer. */
export function askTv(code: string, command: unknown[], onanswer: (state?: object) => void) {
  const n = ++sent
  const isLast = () => n === sent
  queue = queue.then(async () => {
    const state = await post(code, command)
    // Only the last answer counts, otherwise a slider would jump back under the finger.
    if (!state || isLast()) onanswer(state)
    // Wi-Fi waking up, TV asleep: try again on our own.
    if (!state) setTimeout(() => isLast() && askTv(code, ['read'], onanswer), RETRY)
  })
}

/** Runs one command and gives its own answer; nothing when the TV does not answer. */
export const callTv = <T>(code: string, command: unknown[]) => post(code, command) as Promise<T | undefined>

async function post(code: string, command: unknown[]): Promise<object | undefined> {
  try {
    const r = await fetch('./settings', {
      method: 'POST',
      headers: { 'X-Code': code },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(TV_TIMEOUT),
    })
    return r.ok ? ((await r.json()) ?? undefined) : undefined
  } catch {
    return undefined
  }
}
