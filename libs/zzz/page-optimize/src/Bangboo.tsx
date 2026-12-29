import { bangbooAsset } from '@zenless-companion/zzz/assets/bangboos'
import {
  allBangbooLevelKeys,
  type BangbooKey,
  bangbooMaxLevels,
  type CharacterKey,
} from '@zenless-companion/zzz/consts'
import type { TeamBangboo } from '@zenless-companion/zzz/db'
import { teamCharacterKeys } from '@zenless-companion/zzz/db'
import {
  useCharacterContext,
  useDatabaseContext,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import { bangbooReach } from '@zenless-companion/zzz/formula/bangboo-reach'
import { BangbooSheetDisplay } from '@zenless-companion/zzz/formula-ui'
import { BangbooName } from '@zenless-companion/zzz/ui/bangboo'
import { useCharacterNames } from '@zenless-companion/zzz/ui/character'
import { TriangleAlertIcon } from 'lucide-react'
import { Suspense, useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BangbooPicker } from './BangbooPicker'
import { MemberButton } from './MemberButton'
import { NumberField } from './NumberField'

/** The squad's Bangboo, which isn't in the roster or in a Live Import. */
export function BangbooSlot() {
  const { t } = useTranslation('page_optimize')
  const { teams } = useDatabaseContext().database
  const { key: teamKey } = useCharacterContext()!
  const bangboo = useTeamSlice(teamKey, ({ bangboo }) => bangboo)
  const [picking, setPicking] = useState(false)
  const choose = (key: BangbooKey | null) => {
    teams.setBangboo(teamKey, key)
    setPicking(false)
  }

  return (
    <div className="min-w-0 space-y-4">
      <MemberButton
        image={bangboo && bangbooAsset(bangboo.key, 'icon')}
        onClick={() => setPicking(true)}
      >
        {bangboo ? <BangbooName bangbooKey={bangboo.key} /> : t('bangboo.add')}
      </MemberButton>
      <BangbooPicker
        open={picking}
        current={bangboo?.key}
        onClose={() => setPicking(false)}
        onSelect={choose}
      />
      {bangboo && (
        <>
          <BangbooLevels bangboo={bangboo} teamKey={teamKey} />
          <BangbooMissing bangboo={bangboo} teamKey={teamKey} />
          <Suspense fallback={null}>
            <BangbooEffects bangboo={bangboo} teamKey={teamKey} />
          </Suspense>
          <p className="text-muted-foreground text-sm">{t('bangboo.ownDmg')}</p>
        </>
      )}
      <p className="text-muted-foreground text-sm">
        {t('bangboo.notImported')}
      </p>
    </div>
  )
}

type SlotProps = { bangboo: TeamBangboo; teamKey: CharacterKey }

function BangbooLevels({ bangboo, teamKey }: SlotProps) {
  const { t } = useTranslation('page_optimize')
  const { teams } = useDatabaseContext().database
  return (
    <div className="grid grid-cols-3 items-end gap-2">
      {allBangbooLevelKeys.map((key) => (
        <NumberField
          key={key}
          label={t(`bangboo.levels.${key}`)}
          value={bangboo[key]}
          min={1}
          max={bangbooMaxLevels[key]}
          onChange={(level) =>
            teams.setBangbooLevels(teamKey, { [key]: level })
          }
        />
      ))}
    </div>
  )
}

/** Who the squad lacks for the Bangboo's effect, which then doesn't count */
function BangbooMissing({ bangboo, teamKey }: SlotProps) {
  const { t } = useTranslation(['page_optimize', 'page_wengine'])
  const { names } = useCharacterNames()
  const members = useTeamSlice(teamKey, teamCharacterKeys)
  const { missing } = bangbooReach(bangboo, members)
  if (!missing) return null
  const reason =
    'agents' in missing
      ? t('bangboo.missing.agents', {
          names: missing.agents.map((key) => names[key]),
        })
      : 'specialty' in missing
        ? t('bangboo.missing.specialty', {
            specialty: t(`page_wengine:specialty.${missing.specialty}`),
          })
        : t(`bangboo.missing.faction.${missing.faction}`, {
            count: missing.count,
            present: missing.present,
          })
  return (
    <p role="note" className="flex items-start gap-2 text-sm">
      <TriangleAlertIcon
        aria-hidden
        className="mt-0.5 size-4 shrink-0 text-destructive"
      />
      <span>{reason}</span>
    </p>
  )
}

function BangbooEffects({ bangboo, teamKey }: SlotProps) {
  const { teams } = useDatabaseContext().database
  const members = useTeamSlice(teamKey, teamCharacterKeys)
  const setConditional = useCallback(
    (member: CharacterKey, key: string, value: number) =>
      teams.setBangbooConditional(teamKey, member, key, value),
    [teams, teamKey]
  )
  return (
    <BangbooSheetDisplay
      bangboo={bangboo}
      members={members}
      setConditional={setConditional}
    />
  )
}
