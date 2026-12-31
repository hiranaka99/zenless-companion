export const squadHeadingId = (id: string) => `squad-heading-${id}`

export function focusSquad(id: string) {
  const heading = document.getElementById(squadHeadingId(id))
  if (!heading) return false
  heading.focus({ preventScroll: true })
  const { top, bottom } = heading.getBoundingClientRect()
  if (top < 80 || bottom > window.innerHeight * 0.6)
    heading.scrollIntoView?.({ block: 'start' })
  return true
}
