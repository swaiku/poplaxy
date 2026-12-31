/** Downloads and decodes a picture, so that it shows at once. False when it is missing or broken. */
export function preload(src: string) {
  const picture = new Image()
  picture.src = src
  return picture.decode().then(
    () => true,
    () => false,
  )
}

/** For `onerror`: shows another picture in place of one that is missing, or nothing rather than the mark of a broken one. */
export const instead = (src?: string) => (e: Event) => {
  const img = e.currentTarget as HTMLImageElement
  if (!src || img.dataset.instead) return img.removeAttribute('src')
  img.dataset.instead = 'true'
  img.src = src
}
