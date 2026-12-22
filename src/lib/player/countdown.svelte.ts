/** Counts the seconds down, then calls `done`. */
export function createCountdown(seconds: number, done: () => void) {
  let left = $state<number | null>(null)
  let interval: ReturnType<typeof setInterval> | undefined

  function stop() {
    clearInterval(interval)
    left = null
  }
  function start() {
    if (left !== null) return
    left = seconds
    interval = setInterval(() => {
      left = (left ?? 0) - 1
      if (left <= 0) done()
    }, 1000)
  }

  return {
    /** `null` when it is not running. */
    get left() {
      return left
    },
    start,
    stop,
  }
}
