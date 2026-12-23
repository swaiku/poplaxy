// localStorage, where everything the app remembers is kept as JSON.
export function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}

export const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))
