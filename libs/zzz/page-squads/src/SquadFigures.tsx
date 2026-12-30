import { characterPortraits } from '@zenless-companion/zzz/assets/characters'
import { type CharacterKey, maxLevel } from '@zenless-companion/zzz/consts'
import type { ICachedNamedSquad } from '@zenless-companion/zzz/db'
import { maxNamedSquadAgents } from '@zenless-companion/zzz/db'
import { useCharacter } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { CircleAlertIcon, PlusIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { gearGaps } from './squads'
import { useNames } from './useNames'

const places = Array.from({ length: maxNamedSquadAgents }, (_, i) => i)

/** Light behind each Agent. It ends within the art, so it never shows an edge. */
function squadLight(agents: readonly CharacterKey[]): CSSProperties {
  return {
    background: agents
      .map((key, i) => {
        const { attribute } = getCharacterMeta(key)
        const center = ((i + 0.5) / places.length) * 100
        return `radial-gradient(16% 48% at ${center}% 48%, color-mix(in srgb, var(--${attribute}-deep) 60%, transparent) 0, transparent 100%)`
      })
      .join(', '),
  }
}

/** A squad standing on the page. Their art may overlap the place next to them. */
export function SquadFigures({
  squad: { agents },
  lazy,
  onAdd,
  addLabel,
}: {
  squad: ICachedNamedSquad
  lazy: boolean
  /** Leave it out where the squad can't change */
  onAdd?: () => void
  addLabel?: string
}) {
  const { t } = useTranslation('page_squads')
  return (
    <div className="relative isolate -mx-4 max-w-4xl overflow-x-clip px-4 [--art:14rem] md:mx-0 md:overflow-visible md:px-0 md:[--art:26rem]">
      <div
        aria-hidden
        className="absolute inset-x-4 top-0 -z-10 h-(--art) md:inset-x-0"
        style={squadLight(agents)}
      >
        <div className="absolute inset-0 grid grid-cols-3">
          {agents.map((key) => (
            <div key={key} className="relative min-w-0">
              <img
                src={characterPortraits[key]}
                alt=""
                loading={lazy ? 'lazy' : 'eager'}
                decoding="async"
                className="absolute bottom-0 left-1/2 h-full w-[150%] max-w-none -translate-x-1/2 object-contain object-bottom brightness-90 saturate-[.92] md:w-[115%]"
              />
            </div>
          ))}
        </div>
      </div>
      <ul className="grid grid-cols-3">
        {places.map((i) => {
          const agent = agents[i]
          if (agent) return <SquadAgent key={agent} agent={agent} />
          if (i > agents.length || !onAdd) return null
          return (
            <li key="add" className="flex flex-col items-center pt-(--art)">
              <Button
                variant="ghost"
                className="mt-3 h-11 max-w-full px-2 text-primary md:h-9"
                aria-label={addLabel}
                onClick={onAdd}
              >
                <PlusIcon className="hidden sm:block" />
                {t('squad.addAgent')}
              </Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function SquadAgent({ agent }: { agent: CharacterKey }) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const character = useCharacter(agent)
  const gaps = gearGaps(character)
  return (
    <li className="relative flex min-w-0 flex-col items-center px-1 pt-(--art) text-center">
      <Link
        to={`/characters/${agent}`}
        className="mt-3 max-w-full rounded-sm font-display text-2xl text-heading leading-none outline-none after:absolute after:inset-0 after:rounded-md hover:underline focus-visible:after:ring-[3px] focus-visible:after:ring-ring md:text-3xl"
      >
        {names.agent(agent)}
      </Link>
      {character && (
        <p className="mt-1 text-muted-foreground text-sm">
          {t(character.level < maxLevel ? 'squad.level' : 'squad.mindscape', {
            level: character.level,
            mindscape: character.mindscape,
          })}
        </p>
      )}
      {gaps && (
        <ul className="mt-1 space-y-0.5 text-sm">
          {!gaps.owned && <Gap>{t('gaps.notOwned')}</Gap>}
          {gaps.owned && gaps.wengine && <Gap>{t('gaps.wengine')}</Gap>}
          {gaps.owned && !!gaps.discs && (
            <Gap>{t('gaps.discs', { count: gaps.discs })}</Gap>
          )}
        </ul>
      )}
    </li>
  )
}

function Gap({ children }: { children: string }) {
  return (
    <li className="flex items-start justify-center gap-1">
      <CircleAlertIcon
        aria-hidden
        className="mt-[.2em] hidden size-3.5 shrink-0 text-primary sm:block"
      />
      {children}
    </li>
  )
}
