import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { useCharacter, useInventoryLocked } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  AgentIcons,
  AgentProfile,
  DeleteCharacterButton,
  KeepGearSwitch,
} from '@zenless-companion/zzz/ui/character'
import { useTranslation } from 'react-i18next'
import { AgentBuild } from './AgentBuild'
import { CharStatsDisplay } from './CharStatsDisplay'

/** The Agent's editor in a dialog. Their own page has the same parts. */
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
  if (!character) return null
  return (
    <div className="flex flex-col gap-8 px-4 pb-6 md:px-6">
      <div className="flex flex-wrap items-center gap-2 border-b pb-3">
        <AgentIcons characterKey={characterKey} />
        <p className="flex-[1_1_16rem] text-muted-foreground text-sm">
          {locked
            ? t('ui:liveImport.lockedInventory')
            : t('characterEditor.localSave')}
        </p>
        <DeleteCharacterButton characterKey={characterKey} disabled={locked} />
        <Button onClick={onClose} className="ml-auto h-11 px-6 md:h-10">
          {t('characterEditor.done')}
        </Button>
      </div>
      <AgentProfile characterKey={characterKey} />
      <KeepGearSwitch characterKey={characterKey} />
      <AgentBuild characterKey={characterKey} stats={<CharStatsDisplay />} />
    </div>
  )
}
