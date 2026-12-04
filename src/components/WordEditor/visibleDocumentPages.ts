export const visibleDocumentPages = (pages: NodeListOf<HTMLElement>) => {
  const top = -window.innerHeight
  const bottom = 2 * window.innerHeight
  let low = 0
  let high = pages.length
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (pages[middle]!.getBoundingClientRect().bottom < top) low = middle + 1
    else high = middle
  }
  const visible = new Map<number, DOMRect>()
  for (let index = low; index < pages.length; index++) {
    const bounds = pages[index]!.getBoundingClientRect()
    if (bounds.top > bottom) break
    visible.set(index, bounds)
  }
  return visible
}
