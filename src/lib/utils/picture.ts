/** Downloads and decodes a picture, so that it shows at once. False when it is missing or broken. */
export function preload(src: string) {
  const picture = new Image()
  picture.src = src
  return picture.decode().then(
    () => true,
    () => false,
  )
}
