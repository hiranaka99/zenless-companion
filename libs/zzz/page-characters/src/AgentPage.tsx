import { publishHeight } from '@zenless-companion/common/ui'
import {
  characterPortraits,
  portraitSpread,
} from '@zenless-companion/zzz/assets/characters'
import {
  rarityDefIcon,
  specialtyDefIcon,
} from '@zenless-companion/zzz/assets/common'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { useInventoryLocked } from '@zenless-companion/zzz/db-ui'
import {
  AgentFigure,
  attributeLight,
} from '@zenless-companion/zzz/kit/agent-figure'
import { Button } from '@zenless-companion/zzz/kit/button'
import { PageHeading } from '@zenless-companion/zzz/kit/page'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import {
  AgentProfile,
  AgentSwitches,
  AttributeIcon,
  DeleteCharacterButton,
  OptimizeLink,
} from '@zenless-companion/zzz/ui/character'
import { GearMoveProvider } from '@zenless-companion/zzz/ui/gear-move'
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { agentColumns, BuildLoading, figureHeight } from './AgentLoading'
import { loadValidation } from './validation'

const profileRef = publishHeight('--zo-agent-h')

const RosterEditor = lazy(async () => {
  const [{ ValidatedTeams }, { RosterEditor }] = await Promise.all([
    loadValidation(),
    import('@zenless-companion/zzz/formula-ui/roster-editor'),
  ])
  return {
    default: (props: React.ComponentProps<typeof RosterEditor>) => (
      <ValidatedTeams>
        <RosterEditor {...props} />
      </ValidatedTeams>
    ),
  }
})

export function AgentPage({
  characterKey,
  order,
  onDeleted,
}: {
  characterKey: CharacterKey
  /** The Agents that Previous and Next go through. */
  order: readonly CharacterKey[]
  onDeleted: () => void
}) {
  const { t } = useTranslation([
    'page_characters',
    'charNames_gen',
    'sheet',
    'page_wengine',
  ])
  const locked = useInventoryLocked()
  const heading = useRef<HTMLHeadingElement>(null)
  // The link that was used is gone, unless it was Previous or Next.
  useEffect(() => {
    if (document.activeElement === document.body)
      heading.current?.focus({ preventScroll: true })
  }, [])
  const name = t(`charNames_gen:${characterKey}`)
  const { attribute, specialty, rarity } = getCharacterMeta(characterKey)
  const icon = { width: '1.35em', height: '1.35em' }

  return (
    <div className="relative isolate -mx-4 -mt-6 px-4 pt-4 md:-mx-8 md:px-8">
      <div
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 -z-10 h-[52rem] w-full max-w-[56rem] [mask-image:radial-gradient(closest-side,#000_20%,transparent)] lg:-left-40"
        style={attributeLight(attribute)}
      />
      <Button asChild variant="ghost" className="-ml-3 h-11">
        <Link to="/characters">
          <ArrowLeftIcon />
          {t('roster.title')}
        </Link>
      </Button>
      <GearMoveProvider agent={characterKey}>
        <div className={agentColumns}>
          {/* Scrolls until its end is in view and stays there beside the stats. */}
          <div
            ref={profileRef}
            className="flex flex-col gap-5 lg:sticky lg:top-[min(calc(var(--zo-header-h,4rem)+1rem),calc(100dvh-var(--zo-agent-h,100dvh)-1.5rem))] lg:self-start"
          >
            <AgentFigure
              key={`figure-${characterKey}`}
              src={characterPortraits[characterKey]}
              spread={portraitSpread[characterKey]}
              name={name}
              attribute={attribute}
              className={figureHeight}
            />
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-3">
                <PageHeading
                  ref={heading}
                  tabIndex={-1}
                  className="min-w-0 text-6xl outline-none [overflow-wrap:anywhere]"
                >
                  {name}
                </PageHeading>
                <Neighbours characterKey={characterKey} order={order} />
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                <li className="flex items-center gap-1.5">
                  <img src={rarityDefIcon(rarity)} alt="" style={icon} />
                  {t('filter.rankName', { rank: rarity })}
                </li>
                <li className="flex items-center gap-1.5">
                  <AttributeIcon attribute={attribute} />
                  {t(`sheet:attributes.${attribute}`)}
                </li>
                <li className="flex items-center gap-1.5">
                  <img src={specialtyDefIcon(specialty)} alt="" style={icon} />
                  {t(`page_wengine:specialty.${specialty}`)}
                </li>
              </ul>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <OptimizeLink
                characterKey={characterKey}
                variant="default"
                className="px-8"
              />
              <Button asChild variant="outline" className="h-11 md:h-10">
                <Link
                  to={`/discs?view=farming&agent=${characterKey}`}
                  aria-label={t('farmFor', { name })}
                >
                  {t('farmDiscs')}
                </Link>
              </Button>
            </div>
            <AgentProfile
              key={`profile-${characterKey}`}
              characterKey={characterKey}
            />
            <AgentSwitches characterKey={characterKey} />
            <DeleteCharacterButton
              key={characterKey}
              characterKey={characterKey}
              disabled={locked}
              onDeleted={onDeleted}
              className="-ml-3 self-start"
            />
          </div>
          <Suspense fallback={<BuildLoading />}>
            <RosterEditor key={characterKey} characterKey={characterKey} />
          </Suspense>
        </div>
      </GearMoveProvider>
    </div>
  )
}

function Neighbours({
  characterKey,
  order,
}: {
  characterKey: CharacterKey
  order: readonly CharacterKey[]
}) {
  const { t } = useTranslation(['page_characters', 'charNames_gen'])
  if (order.length < 2) return null
  const index = order.indexOf(characterKey)
  const previous = order.at(index - 1)!
  const next = order[(index + 1) % order.length]
  const name = (key: CharacterKey) => t(`charNames_gen:${key}`)
  return (
    <nav
      aria-label={t('characterEditor.others')}
      className="-mr-3 flex shrink-0 lg:mr-0"
    >
      <Button asChild variant="ghost" className="size-11">
        <Link
          to={`/characters/${previous}`}
          title={name(previous)}
          aria-label={t('characterEditor.previous', { name: name(previous) })}
        >
          <ChevronLeftIcon />
        </Link>
      </Button>
      <Button asChild variant="ghost" className="size-11">
        <Link
          to={`/characters/${next}`}
          title={name(next)}
          aria-label={t('characterEditor.next', { name: name(next) })}
        >
          <ChevronRightIcon />
        </Link>
      </Button>
    </nav>
  )
}
