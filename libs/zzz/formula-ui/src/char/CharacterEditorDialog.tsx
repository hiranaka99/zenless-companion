import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { CharacterEditorDialog } from '@zenless-companion/zzz/ui/character'
import { lazy } from 'react'

export const CharacterEditorContent = lazy(() =>
  import('./CharacterEditor.js').then(({ CharacterEditorContent }) => ({
    default: CharacterEditorContent,
  }))
)

export function CharacterEditor({
  characterKey,
  onClose,
}: {
  characterKey?: CharacterKey
  onClose: () => void
}) {
  return characterKey ? (
    <CharacterEditorDialog characterKey={characterKey} onClose={onClose}>
      <CharacterEditorContent
        key={characterKey}
        characterKey={characterKey}
        onClose={onClose}
      />
    </CharacterEditorDialog>
  ) : null
}
