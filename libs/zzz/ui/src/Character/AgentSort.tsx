import type { ComponentProps } from 'react'
import { SortControl } from '../Components/SortControl'
import { type CharacterSortKey, characterSortKeys } from './CharacterSort'

export function AgentSort(
  props: Pick<
    ComponentProps<typeof SortControl<CharacterSortKey>>,
    'value' | 'onChange' | 'ascending' | 'onChangeAsc'
  >
) {
  return (
    <SortControl
      {...props}
      sortKeys={characterSortKeys}
      variant="outline"
      // As tall as the other controls in its row on a phone.
      buttonClassName="max-md:h-11 max-md:min-w-11"
    />
  )
}
