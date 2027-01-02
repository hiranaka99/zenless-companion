import {
  type BangbooEffect,
  type critModeKey,
  getTeamEnemy,
  stunnedStatesDiffer,
  type TeamConditional,
} from '@zenless-companion/zzz/db'
import {
  OptConfigContext,
  useCharacterContext,
  usePickedEnemy,
  useTeamSlice,
} from '@zenless-companion/zzz/db-ui'
import {
  useResolvedOptTarget,
  useSetupOwner,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { TriangleAlertIcon } from 'lucide-react'
import { type ReactNode, useContext, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { bangbooText, countConditionals, stunnedText } from '../assumptions'
import {
  openHitMode,
  openSetting,
  type SetupSection,
} from '../optimizeSections'
import { useTargetAgent } from '../targetChoice'

/**
 * What the next search takes for granted. Each part opens its control, as they
 * are spread over the whole page. Those of another Agent's setup are
 * on that Agent's page, which the page links to.
 */
export function SearchAssumptions({
  critMode,
  conditionals,
  bangboo,
  wengineConditionals,
  setConditionals,
  openSetup,
  openSetConditionals,
  openHits,
}: {
  critMode: critModeKey
  conditionals: readonly TeamConditional[]
  bangboo: BangbooEffect | undefined
  /** Whether any eligible W-Engine has conditional effects. */
  wengineConditionals: boolean
  /** Whether the eligible discs can complete a 4p set with some. */
  setConditionals: boolean
  openSetup: (section: SetupSection) => void
  openSetConditionals: () => void
  /** Opens the list of several hits, where each one has its Stunned state. */
  openHits: () => void
}) {
  const { t } = useTranslation(['page_optimize', 'bangbooNames_gen'])
  const { key } = useCharacterContext()!
  const { hits } = useResolvedOptTarget()
  const own = !useTargetAgent()
  const counts = countConditionals(key, conditionals)
  const differ = stunnedStatesDiffer(hits)
  const enemy = usePickedEnemy(useTeamSlice(useSetupOwner()!, getTeamEnemy))
  const titleId = useId()
  // A W-Engine that isn't searched has its conditionals on the Setup tab only.
  const { optWengine } = useContext(OptConfigContext).optConfig
  const openWengine = () =>
    optWengine ? openSetting('wengine') : openSetup('Conditionals')
  const inSetup = (open: () => void) => (own ? open : undefined)
  return (
    <fieldset
      aria-labelledby={titleId}
      className="min-w-0 flex flex-wrap items-center gap-x-1 text-muted-foreground text-sm"
    >
      <p id={titleId} className="mr-1">
        {t('assumptions.title')}
      </p>
      <Part onClick={inSetup(openHitMode)}>
        {t('hitMode', { mode: t(`hitModes.${critMode}`) })}
      </Part>
      {enemy && (
        <Part onClick={inSetup(() => openSetup('enemyStats'))}>
          {t(enemy.changed ? 'assumptions.enemyChanged' : 'assumptions.enemy', {
            name: enemy.choice.name,
          })}
        </Part>
      )}
      {bangboo && (
        <Part onClick={inSetup(() => openSetup('teammates'))}>
          {bangbooText(t, bangboo)}
        </Part>
      )}
      <Part
        onClick={inSetup(differ ? openHits : () => openSetup('enemyStats'))}
      >
        {stunnedText(t, hits, counts.stunned)}
      </Part>
      <Part onClick={inSetup(() => openSetup('Conditionals'))}>
        {t('assumptions.setup', { count: counts.setup })}
      </Part>
      {(wengineConditionals || counts.wengine > 0) && (
        <Part onClick={optWengine ? openWengine : inSetup(openWengine)}>
          {t('assumptions.wengine', { count: counts.wengine })}
        </Part>
      )}
      {(setConditionals || counts.disc > 0) && (
        <Part warn={!counts.disc} onClick={openSetConditionals}>
          {t('assumptions.disc', { count: counts.disc })}
        </Part>
      )}
    </fieldset>
  )
}

function Part({
  warn = false,
  onClick,
  children,
}: {
  warn?: boolean
  /** Missing if the control isn't on this page. */
  onClick: (() => void) | undefined
  children: ReactNode
}) {
  if (!onClick) return <span className="px-1.5">{children}</span>
  return (
    <Button
      variant="link"
      onClick={onClick}
      className={cn(
        'h-auto min-h-11 whitespace-normal px-1.5! py-1 text-left font-normal text-foreground underline decoration-1 decoration-input hover:decoration-current md:min-h-8',
        warn && 'font-medium'
      )}
    >
      {warn && <TriangleAlertIcon className="text-destructive" />}
      {children}
    </Button>
  )
}
