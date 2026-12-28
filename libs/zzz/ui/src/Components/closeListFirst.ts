/**
 * Escape in a Material UI picker with an open list closes only the list. Kit
 * pickers don't need this, because their list is a layer of its own.
 */
export function closeListFirst(event: KeyboardEvent) {
  if (!(event.target instanceof Element)) return
  const picker = event.target.closest('.MuiAutocomplete-root')
  if (picker?.querySelector('[aria-expanded="true"]')) event.preventDefault()
}
