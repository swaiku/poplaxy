/** Keeps the answers by name, so that each one is asked once; a failure is asked again. */
export function once<T>() {
  const kept = new Map<string, Promise<T>>()
  return (name: string, ask: () => Promise<T>) => {
    let request = kept.get(name)
    if (!request) {
      request = ask()
      request.catch(() => kept.delete(name))
      kept.set(name, request)
    }
    return request
  }
}
