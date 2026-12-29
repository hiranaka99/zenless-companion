import { characterPortraits } from '@zenless-companion/zzz/assets/characters'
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
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import {
  AgentProfile,
  AttributeIcon,
  DeleteCharacterButton,
  KeepGearSwitch,
  OptimizeLink,
} from '@zenless-companion/zzz/ui/character'
import { GearMoveProvider } from '@zenless-companion/zzz/ui/gear-move'
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { loadValidation } from './validation'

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
}: {
  characterKey: CharacterKey
  /** The Agents that Previous and Next go through. */
  order: readonly CharacterKey[]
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
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" className="-ml-3 h-11">
          <Link to="/characters">
            <ArrowLeftIcon />
            {t('roster.title')}
          </Link>
        </Button>
        <Neighbours characterKey={characterKey} order={order} />
      </div>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5 lg:self-start">
          <AgentFigure
            key={`figure-${characterKey}`}
            src={characterPortraits[characterKey]}
            name={name}
            attribute={attribute}
            className="h-[min(56vh,34rem)]"
          />
          <div className="flex flex-col gap-2">
            <PageHeading
              ref={heading}
              tabIndex={-1}
              className="text-6xl outline-none [overflow-wrap:anywhere]"
            >
              {name}
            </PageHeading>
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
          <AgentProfile
            key={`profile-${characterKey}`}
            characterKey={characterKey}
          />
          <div className="flex flex-wrap items-center gap-2">
            <OptimizeLink
              characterKey={characterKey}
              variant="default"
              className="px-8"
            />
            <Button asChild variant="outline" className="pointer-coarse:h-11">
              <Link
                to={`/discs?view=farming&agent=${characterKey}`}
                aria-label={t('farmFor', { name })}
              >
                {t('farmDiscs')}
              </Link>
            </Button>
            <DeleteCharacterButton
              key={characterKey}
              characterKey={characterKey}
              disabled={locked}
            />
          </div>
          <KeepGearSwitch characterKey={characterKey} />
        </div>
        <GearMoveProvider agent={characterKey}>
          <Suspense fallback={<BuildLoading />}>
            <RosterEditor key={characterKey} characterKey={characterKey} />
          </Suspense>
        </GearMoveProvider>
      </div>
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
      className="ml-auto flex min-w-0 gap-1"
    >
      <Button asChild variant="ghost" className="h-11 min-w-11">
        <Link
          to={`/characters/${previous}`}
          aria-label={t('characterEditor.previous', { name: name(previous) })}
        >
          <ChevronLeftIcon />
          <span className="hidden sm:inline">{name(previous)}</span>
        </Link>
      </Button>
      <Button asChild variant="ghost" className="h-11 min-w-11">
        <Link
          to={`/characters/${next}`}
          aria-label={t('characterEditor.next', { name: name(next) })}
        >
          <span className="hidden sm:inline">{name(next)}</span>
          <ChevronRightIcon />
        </Link>
      </Button>
    </nav>
  )
}

function BuildLoading() {
  const { t } = useTranslation('ui')
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="sr-only">
        {t('loadingCharacterEditor')}
      </p>
      <Skeleton className="mb-1 h-9 w-24" />
      {Array.from({ length: 7 }, (_, index) => (
        <Skeleton key={index} className="h-14 w-full" />
      ))}
      <Skeleton className="mt-8 mb-1 h-9 w-24" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}
