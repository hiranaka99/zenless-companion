import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import { wengineThumbnail } from '@zenless-companion/zzz/assets/wengines'
import {
  allDiscSlotKeys,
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
