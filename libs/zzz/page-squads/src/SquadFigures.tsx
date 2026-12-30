import { characterPortraits } from '@zenless-companion/zzz/assets/characters'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { ICachedNamedSquad } from '@zenless-companion/zzz/db'
import { maxNamedSquadAgents } from '@zenless-companion/zzz/db'
import { useCharacter } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { optimizeAddress } from '@zenless-companion/zzz/util'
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

/**
 * A squad standing on the page. All names are behind all Agents, whose art may
 * overlap the place next to them.
 */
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
  const names = useNames()
  return (
    <div className="relative isolate -mx-4 max-w-4xl overflow-x-clip px-4 [--art:14rem] md:mx-0 md:overflow-visible md:px-0 md:[--art:26rem]">
      <div
        aria-hidden
        className="absolute inset-x-4 top-0 -z-10 h-(--art) md:inset-x-0"
        style={squadLight(agents)}
      >
        <div className="absolute inset-0 grid grid-cols-3">
          {agents.map((key) => (
            <SquadName key={key} agent={key} name={names.agent(key)} />
          ))}
        </div>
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

function SquadName({ agent, name }: { agent: CharacterKey; name: string }) {
  return (
    <div className="@container min-w-0">
      <div
        className="whitespace-nowrap pt-[8%] text-center font-display leading-[.85]"
        style={{
          color: `var(--${getCharacterMeta(agent).attribute}-deep)`,
          fontSize: `min(${Math.round(225 / Math.max(name.length, 4))}cqw, 12rem)`,
        }}
      >
        {name}
      </div>
    </div>
  )
}

function SquadAgent({ agent }: { agent: CharacterKey }) {
  const { t } = useTranslation('page_squads')
  const names = useNames()
  const character = useCharacter(agent)
  const gaps = gearGaps(character)
  const name = names.agent(agent)
  return (
    <li className="relative flex min-w-0 flex-col items-center px-1 pt-(--art) text-center">
      <Link
        to={`/characters/${agent}`}
        className="mt-3 max-w-full rounded-sm font-display text-2xl text-heading leading-none outline-none after:absolute after:inset-0 after:rounded-md hover:underline focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 md:text-3xl"
      >
        {name}
      </Link>
      {character && (
        <p className="mt-1 text-muted-foreground text-sm">
          {t('squad.level', {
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
      <Link
        to={optimizeAddress(agent)}
        aria-label={t('squad.optimizeAgent', { name })}
        className="relative z-10 mt-auto inline-flex min-h-11 items-center rounded-sm px-2 font-medium text-primary text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-9"
      >
        {t('squad.optimize')}
      </Link>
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
