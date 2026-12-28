import { on } from 'svelte/events'

const CLOSE = 4 // px

/** Tells the styles on which side a list goes on (`data-more`, app.css): its scroll bar is hidden. */
export function showsMore(node: HTMLElement) {
  const measure = () => {
    const above = node.scrollTop > CLOSE
    const below = node.scrollTop + node.clientHeight < node.scrollHeight - CLOSE
    node.dataset.more = above && below ? 'both' : above ? 'above' : below ? 'below' : ''
  }
  const size = new ResizeObserver(measure)
  const content = new MutationObserver(measure)
  size.observe(node)
  content.observe(node, { childList: true, subtree: true })
  const stop = on(node, 'scroll', measure)
  measure()
  return () => (stop(), size.disconnect(), content.disconnect())
}
