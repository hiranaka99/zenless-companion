/**
 * Escape in a Material UI picker with an open list closes only the list. Kit
 * pickers don't need this, because their list is a layer of its own.
 */
export function closeListFirst(event: KeyboardEvent) {
  const picker = (event.target as Element).closest('.MuiAutocomplete-root')
  if (picker?.querySelector('[aria-expanded="true"]')) event.preventDefault()
}
