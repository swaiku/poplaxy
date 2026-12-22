/** A timeout where starting again replaces the one that was waiting. */
export function timer() {
  let id: ReturnType<typeof setTimeout> | undefined
  const clear = () => clearTimeout(id)
  const start = (action: () => void, delay: number) => {
    clear()
    id = setTimeout(action, delay)
  }
  return { start, clear }
}
