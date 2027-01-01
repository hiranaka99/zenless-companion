/**
 * Ref for a column as tall as the window. Until the page scrolls, a notice can
 * push its end out of view. Padding keeps its content above that. Changing the
 * height instead would move the page while it scrolls.
 */
export function endAtWindow(node: HTMLElement | null) {
  if (!node) return
  const update = () => {
    const hidden = node.getBoundingClientRect().bottom - window.innerHeight
    const padding = `${Math.max(0, hidden)}px`
    if (node.style.paddingBottom !== padding) node.style.paddingBottom = padding
  }
  update()
  // A notice that comes or goes changes the height of the page.
  const observer = new ResizeObserver(update)
  observer.observe(document.body)
  window.addEventListener('scroll', update, { passive: true })
  window.addEventListener('resize', update)
  return () => {
    observer.disconnect()
    window.removeEventListener('scroll', update)
    window.removeEventListener('resize', update)
  }
}
