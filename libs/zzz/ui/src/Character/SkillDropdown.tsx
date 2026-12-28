import { range } from '@zenless-companion/common/util'
import { commonDefIcon } from '@zenless-companion/zzz/assets/common'
import {
  coreByLevel,
  type SkillKey,
  skillByLevel,
} from '@zenless-companion/zzz/consts'
import {
  useCharacterContext,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { MenuButton } from '@zenless-companion/zzz/kit/menu-button'
import { useTranslation } from 'react-i18next'
import { CoreTooltip, SkillTooltip } from '../GameTooltip'

export function SkillDropdown({ skillKey }: { skillKey: SkillKey | 'core' }) {
  const { database } = useDatabaseContext()
  const { t } = useTranslation('page_characters')
  const character = useCharacterContext()!
  const level = character[skillKey]
  const levels =
    skillKey === 'core'
      ? range(0, coreByLevel(character.level))
      : range(1, skillByLevel(character.level))
  const dropdown = (
    <MenuButton
      className="h-11 w-full"
      icon={
        <img src={commonDefIcon(skillKey)} alt="" className="-ml-1 size-7" />
      }
      value={level}
      onSelect={(next) =>
        database.chars.set(character.key, { [skillKey]: next })
      }
      choices={levels.map((level) => ({
        value: level,
        label: t(skillKey, { level }),
      }))}
    >
      <span className="mr-auto">{t(skillKey, { level })}</span>
    </MenuButton>
  )
  return skillKey === 'core' ? (
    <CoreTooltip characterKey={character.key} core={level}>
      {dropdown}
    </CoreTooltip>
  ) : (
    <SkillTooltip
      characterKey={character.key}
      skillKey={skillKey}
      level={level}
    >
      {dropdown}
    </SkillTooltip>
  )
}
