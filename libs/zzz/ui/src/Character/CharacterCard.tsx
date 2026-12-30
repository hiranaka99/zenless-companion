import {
  characterCircles,
  characterSelections,
} from '@zenless-companion/zzz/assets/characters'
import { commonDefIcon } from '@zenless-companion/zzz/assets/common'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import {
  allDiscSlotKeys,
  allSkillKeys,
  type CharacterKey,
  maxLevel,
  milestoneMaxLevel,
} from '@zenless-companion/zzz/consts'
import type { ICachedCharacter } from '@zenless-companion/zzz/db'
import {
  useCharacter,
  useDiscSets,
  useDiscs,
  useKeepGear,
  useWengine,
} from '@zenless-companion/zzz/db-ui'
import { cn } from 'cn'
import { ShieldIcon } from 'lucide-react'
import { memo, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CoreTooltip, SkillTooltip } from '../GameTooltip'
import { AgentIcons } from './AgentIcons'
import { OptimizeLink } from './OptimizeLink'

/** The portrait and the name, on the page itself. */
export function AgentPortrait({
  characterKey,
  name,
  imagePriority,
}: {
  characterKey: CharacterKey
  name: string
  imagePriority?: 'high' | 'auto'
}) {
  return (
    <>
      <img
        src={characterSelections[characterKey]}
        alt=""
        loading={imagePriority ? 'eager' : 'lazy'}
        fetchPriority={imagePriority}
        decoding="async"
        style={{ aspectRatio: '256 / 250' }}
        className="w-full object-contain brightness-90 transition-[filter] duration-200 group-hover:brightness-105"
      />
      <span
        title={name}
        className="mt-2 block truncate font-display text-2xl text-heading leading-tight"
      >
        {name}
      </span>
    </>
  )
}

export const equippedDiscCount = ({ equippedDiscs }: ICachedCharacter) =>
  allDiscSlotKeys.filter((slot) => equippedDiscs[slot]).length

/** The W-Engine and Drive Disc sets an Agent has, and hollow marks for the rest. */
export function GearMarks({ character }: { character: ICachedCharacter }) {
  const wengine = useWengine(character.equippedWengine)
  const sets = Object.entries(useDiscSets(useDiscs(character.equippedDiscs)))
  sets.sort(([, a], [, b]) => b - a)
  const missing = allDiscSlotKeys.length - equippedDiscCount(character)
  return (
    <span
      aria-hidden
      className="flex flex-wrap items-center gap-x-1.5 text-[0.8125rem] text-muted-foreground tabular-nums leading-5"
    >
      {wengine ? (
        <GearMark src={wengineThumbnail(wengine.key)} />
      ) : (
        <HollowMark className="size-4 rounded-[2px]" />
      )}
      {sets.map(([key, count]) => (
        <span key={key} className="flex items-center gap-0.5">
          <GearMark src={discDefIcon(key)} />
          {count > 1 && count}
        </span>
      ))}
      {!!missing && (
        <span className="flex items-center gap-0.5">
          {Array.from({ length: missing }, (_, index) => (
            <HollowMark key={index} className="size-3 rounded-full" />
          ))}
        </span>
      )}
    </span>
  )
}

const GearMark = ({ src }: { src: string }) => (
  <img
    data-mark="filled"
    src={src}
    alt=""
    loading="lazy"
    decoding="async"
    className="size-5 shrink-0 object-contain"
  />
)

const HollowMark = ({ className }: { className: string }) => (
  <span
    data-mark="hollow"
    className={cn('block shrink-0 border border-input', className)}
  />
)

export function useAgentDescription(character: ICachedCharacter | undefined) {
  const { t } = useTranslation('page_characters')
  if (!character) return
  return [
    t('characterCard.description', {
      ...character,
      cap: milestoneMaxLevel[character.promotion],
    }),
    t(
      character.equippedWengine
        ? 'characterCard.wengine'
        : 'characterCard.noWengine'
    ),
    t('characterCard.discs', { count: equippedDiscCount(character) }),
  ].join(' ')
}

/** Has its place in a positioned element with the class `group`. */
export const CharacterCard = memo(function CharacterCard({
  characterKey,
  imagePriority,
}: {
  characterKey: CharacterKey
  imagePriority?: 'high' | 'auto'
}) {
  const { t } = useTranslation(['page_characters', 'charNames_gen'])
  const name = t(`charNames_gen:${characterKey}`)
  const descriptionId = useId()
  const character = useCharacter(characterKey)
  const keepGear = useKeepGear(characterKey)
  const description = useAgentDescription(character)
  if (!character) return null
  const { level, promotion, mindscape } = character
  return (
    <>
      <Link
        to={`/characters/${characterKey}`}
        data-agent={characterKey}
        aria-label={t('characterCard.edit', { name })}
        aria-describedby={descriptionId}
        className="block rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
      >
        <AgentPortrait
          characterKey={characterKey}
          name={name}
          imagePriority={imagePriority}
        />
        <span className="mt-0.5 flex items-center gap-2 text-sm">
          {level < maxLevel && (
            <span>
              {t('charLevel', { level })}{' '}
              <span className="text-muted-foreground">
                / {milestoneMaxLevel[promotion]}
              </span>
            </span>
          )}
          <span>{t('mindscape', { level: mindscape })}</span>
          {keepGear && (
            <span title={t('characterCard.protected')}>
              <ShieldIcon className="size-4 text-muted-foreground" />
              <span className="sr-only">{t('characterCard.protected')}</span>
            </span>
          )}
          <AgentIcons
            characterKey={characterKey}
            className="ml-auto text-[0.8125rem]"
          />
        </span>
        <span className="mt-2 flex min-h-5 items-center pointer-coarse:pr-16">
          <GearMarks character={character} />
        </span>
        <span id={descriptionId} hidden>
          {description}
          {keepGear && ` ${t('characterCard.protectedDescription')}`}
        </span>
      </Link>
      <OptimizeLink
        characterKey={characterKey}
        variant="link"
        className="absolute -right-1 -bottom-3 px-1 text-[0.8125rem] transition-opacity focus-visible:opacity-100 md:h-11 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100"
      />
    </>
  )
})

/** The Agent in one row, with their level, Mindscape and skills. */
export const CompactCharacterCard = memo(function CompactCharacterCard({
  characterKey,
  onClick,
}: {
  characterKey: CharacterKey
  onClick: () => void
}) {
  const { t } = useTranslation(['page_characters', 'charNames_gen'])
  const character = useCharacter(characterKey)
  const { level = 0, promotion = 0, mindscape = 0, core = 0 } = character ?? {}
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-lg p-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <img
        loading="eager"
        fetchPriority="high"
        decoding="async"
        alt=""
        src={characterCircles[characterKey]}
        style={{ width: 64, height: 64 }}
        className="shrink-0"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-display text-2xl text-heading leading-tight">
            {t(`charNames_gen:${characterKey}`)}
          </span>
          <AgentIcons characterKey={characterKey} />
        </span>
        <span className="flex items-center gap-1.5 text-sm">
          {t('charLevel', { level })}
          <span className="text-muted-foreground">
            / {milestoneMaxLevel[promotion]}
          </span>
          <span>{t('mindscape', { level: mindscape })}</span>
        </span>
        <span className="flex flex-wrap gap-x-2.5 gap-y-1 text-sm">
          {allSkillKeys.map((skill) => (
            <SkillTooltip
              key={skill}
              characterKey={characterKey}
              skillKey={skill}
              level={character?.[skill]}
            >
              <SkillLevel skill={skill} level={character?.[skill] ?? 0} />
            </SkillTooltip>
          ))}
          <CoreTooltip characterKey={characterKey} core={core}>
            <SkillLevel skill="core" level={core} />
          </CoreTooltip>
        </span>
      </span>
    </button>
  )
})

function SkillLevel({
  skill,
  level,
}: {
  skill: Parameters<typeof commonDefIcon>[0]
  level: number
}) {
  return (
    <span className="flex items-center gap-1">
      <img
        src={commonDefIcon(skill)}
        alt=""
        style={{ width: 20, height: 20 }}
      />
      {level}
    </span>
  )
}
