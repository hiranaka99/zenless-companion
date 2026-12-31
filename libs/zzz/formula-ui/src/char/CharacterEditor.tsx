import type { CharacterKey } from '@zenless-companion/zzz/consts'
import {
  CharacterContext,
  useCharacter,
  useFollowsGameSync,
  useInventoryLocked,
} from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  AgentIcons,
  AgentProfile,
  DeleteCharacterButton,
} from '@zenless-companion/zzz/ui/character'
import { useTranslation } from 'react-i18next'
import { AgentSkills } from './AgentBuild'

/**
 * The Agent's own values in a dialog. The Gear row of Optimize has their gear and
 * stats, and their own page has all of it.
 */
export function CharacterEditorContent({
  characterKey,
  onClose,
}: {
  characterKey: CharacterKey
  onClose: () => void
}) {
  const { t } = useTranslation(['page_characters', 'ui'])
  const character = useCharacter(characterKey)
  const locked = useInventoryLocked()
  const followsGameSync = useFollowsGameSync()
  if (!character) return null
  return (
    <div className="flex flex-col gap-8 px-4 pb-6 md:px-6">
      <div className="flex flex-wrap items-center gap-2 border-b pb-3">
        <AgentIcons characterKey={characterKey} />
        {locked && (
          <p className="flex-[1_1_16rem] text-muted-foreground text-sm">
            {t(
              followsGameSync
                ? 'ui:liveImport.gameSyncLocked'
                : 'ui:liveImport.lockedInventory'
            )}
          </p>
        )}
        <DeleteCharacterButton characterKey={characterKey} disabled={locked} />
        <Button onClick={onClose} className="ml-auto h-11 px-6 md:h-10">
          {t('characterEditor.done')}
        </Button>
      </div>
      <AgentProfile characterKey={characterKey} />
      <CharacterContext.Provider value={character}>
        {/* The key closes open menus when the lock changes. */}
        <fieldset key={String(locked)} disabled={locked} className="min-w-0">
          <AgentSkills />
        </fieldset>
      </CharacterContext.Provider>
    </div>
  )
}
