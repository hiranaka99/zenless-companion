import type { Read } from '@zenless-companion/game-opt/engine'
import { TagContext } from '@zenless-companion/game-opt/formula-ui'
import {
  ConditionalValuesContext,
  type CondValue,
  DocumentDisplay,
  FieldDisplayList,
  SetConditionalContext,
  type SetConditionalFunc,
  TagFieldDisplay,
  TagFieldSourceContext,
} from '@zenless-companion/game-opt/sheet-ui'
import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import {
  factionDefIcon,
  specialtyDefIcon,
} from '@zenless-companion/zzz/assets/common'
import type { CharacterKey, DiscSetKey } from '@zenless-companion/zzz/consts'
import { teamCharacterKeys } from '@zenless-companion/zzz/db'
import {
  useCharacter,
  useCharacterContext,
  useDatabaseContext,
  useDiscSets,
  useDiscs,
  useTeamSlice,
  useWengine,
} from '@zenless-companion/zzz/db-ui'
import { isSharedConditional, type Tag } from '@zenless-companion/zzz/formula'
import {
  listingBuffSource,
  TeammateBuffSources,
  TeammateDiscSheetDisplay,
  TeammateWengineSheetDisplay,
  tagToTagField,
  useSetConditionals,
  useTeammateBuffDisplayData,
} from '@zenless-companion/zzz/formula-ui'
import { getCharacterMeta } from '@zenless-companion/zzz/stats/character-meta'
import { ElementIcon } from '@zenless-companion/zzz/svgicons/element'
import { CharacterName } from '@zenless-companion/zzz/ui/character'
import type { ReactNode } from 'react'
import { memo, useCallback, useContext, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentPicker } from './AgentPicker'
import { BangbooSlot } from './Bangboo'
import { MemberButton } from './MemberButton'
import { MemberLink } from './MemberLink'

const EXTRA_TEAMMATE_SLOTS = [1, 2] as const

export function TeammatesSection() {
  const { database } = useDatabaseContext()
  const { key: mainCharacterKey } = useCharacterContext()!
  const teammates = useTeamSlice(mainCharacterKey, teamCharacterKeys)
  const [pickingSlot, setPickingSlot] = useState<1 | 2>()

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] items-start gap-x-8 gap-y-6">
      <AgentPicker
        open={pickingSlot !== undefined}
        onClose={() => setPickingSlot(undefined)}
        onSelect={(ck) => {
          if (!pickingSlot) return
          // An outdated tab would add them to its roster in memory only.
          if (ck && database.isCurrent()) database.chars.getOrCreate(ck)
          database.teams.setTeammate(mainCharacterKey, ck, pickingSlot - 1)
        }}
        current={pickingSlot && teammates[pickingSlot]}
        teammateOf={mainCharacterKey}
      />
      {EXTRA_TEAMMATE_SLOTS.map((slot) => (
        <TeammateSlotColumn
          key={slot}
          slot={slot}
          teammateKey={teammates[slot]}
          mainCharacterKey={mainCharacterKey}
          onPick={setPickingSlot}
        />
      ))}
      <BangbooSlot />
    </div>
  )
}

const TeammateSlotColumn = memo(function TeammateSlotColumn({
  slot,
  teammateKey,
  mainCharacterKey,
  onPick,
}: {
  slot: 1 | 2
  teammateKey: CharacterKey | undefined
  mainCharacterKey: CharacterKey
  onPick: (slot: 1 | 2) => void
}) {
  const { t } = useTranslation('page_optimize')
  return (
    <div className="min-w-0 space-y-4">
      <div>
        <MemberButton
          image={teammateKey && characterSelections[teammateKey]}
          onClick={() => onPick(slot)}
        >
          {teammateKey ? (
            <CharacterName characterKey={teammateKey} />
          ) : (
            t(`addTeammate.${slot}`)
          )}
        </MemberButton>
        {teammateKey && <TeammateProfile teammateKey={teammateKey} />}
      </div>
      {teammateKey && (
        <TeammateBuffs
          teammateKey={teammateKey}
          mainCharacterKey={mainCharacterKey}
        />
      )}
    </div>
  )
})

function TeammateProfile({ teammateKey }: { teammateKey: CharacterKey }) {
  const { t } = useTranslation(['page_wengine', 'sheet'])
  const { specialty, faction, attribute } = getCharacterMeta(teammateKey)
  return (
    <div className="flex flex-wrap items-center gap-x-4 text-muted-foreground text-sm">
      <span className="flex items-center gap-1.5">
        <ElementIcon ele={attribute} />
        {t(`sheet:attributes.${attribute}`)}
      </span>
      <span className="flex items-center gap-1.5">
        <img src={specialtyDefIcon(specialty)} alt="" className="size-5" />
        {t(`page_wengine:specialty.${specialty}`)}
      </span>
      <img src={factionDefIcon(faction)} alt="" className="size-6" />
      <MemberLink characterKey={teammateKey} className="ml-auto" />
    </div>
  )
}

function TeammateBuffs({
  teammateKey,
  mainCharacterKey,
}: {
  teammateKey: CharacterKey
  mainCharacterKey: CharacterKey
}) {
  // Pull teammate loadout. We only display buffs that would apply to the
  // currently-optimized (main) character.
  const character = useCharacter(teammateKey)
  const discs = useDiscs(character?.equippedDiscs)
  const sets = useDiscSets(discs)
  const wengine = useWengine(character?.equippedWengine)
  const tag = useMemo(
    () => ({
      src: teammateKey,
      dst: mainCharacterKey,
      preset: 'preset0' as const,
    }),
    [teammateKey, mainCharacterKey]
  )

  return (
    <TeammateConditionalProvider
      teammateKey={teammateKey}
      mainCharacterKey={mainCharacterKey}
    >
      <TagContext.Provider value={tag}>
        <TeammateBuffsContent
          teammateKey={teammateKey}
          mindscape={character?.mindscape ?? 0}
          sets={sets}
          wengine={wengine}
        />
      </TagContext.Provider>
    </TeammateConditionalProvider>
  )
}

function TeammateBuffsContent({
  teammateKey,
  mindscape,
  sets,
  wengine,
}: {
  teammateKey: CharacterKey
  mindscape: number
  sets: Partial<Record<DiscSetKey, number>>
  wengine: ReturnType<typeof useWengine>
}) {
  const { t } = useTranslation(['page_optimize', 'charNames_gen'])
  // Filtered kit / wengine / disc documents for teammate team buffs.
  const {
    kitDocuments,
    wengineDocuments,
    discDisplays,
    listingOnlyReads,
    hiddenOutsideRoster,
  } = useTeammateBuffDisplayData({
    teammateKey,
    mindscape,
    sets,
    wengine,
  })

  if (
    !kitDocuments.length &&
    !wengineDocuments.length &&
    !discDisplays.length &&
    !listingOnlyReads.length
  )
    return null

  return (
    <div className="space-y-2">
      <TeammateBuffSources agent={teammateKey} mindscape={mindscape}>
        {kitDocuments.map((document, index) => (
          <DocumentDisplay key={index} document={document} bgt="light" />
        ))}
      </TeammateBuffSources>
      {hiddenOutsideRoster && (
        <p className="text-muted-foreground text-sm">
          {t('teammateOutsideRoster', {
            agent: t(`charNames_gen:${teammateKey}`),
          })}
        </p>
      )}
      {wengine && !!wengineDocuments.length && (
        <TeammateWengineSheetDisplay
          wengine={wengine}
          documents={wengineDocuments}
        />
      )}
      {discDisplays.map(({ setKey, pieces }) => (
        <TeammateDiscSheetDisplay
          key={setKey}
          setKey={setKey}
          pieces={pieces}
        />
      ))}
      <ListingOnlyFieldList reads={listingOnlyReads} />
    </div>
  )
}

function TeammateConditionalProvider({
  teammateKey,
  mainCharacterKey,
  children,
}: {
  teammateKey: CharacterKey
  mainCharacterKey: CharacterKey
  children: ReactNode
}) {
  // Src is fixed by TagContext (this teammate); clear main-dst leftovers and
  // store dst=null so ownBuff + notOwnBuff both see the toggle. Coalesce still
  // shows legacy All/main rows as checked.
  const setConditionals = useSetConditionals(mainCharacterKey)
  const parentConditionals = useContext(ConditionalValuesContext)
  const setConditional = useCallback<SetConditionalFunc>(
    (sheet, condKey, _src, _dst, condValue) => {
      const row = { sheet, condKey, src: teammateKey, dst: null, condValue }
      setConditionals(
        isSharedConditional(sheet, condKey)
          ? [row]
          : [{ ...row, dst: mainCharacterKey, condValue: 0 }, row]
      )
    },
    [setConditionals, teammateKey, mainCharacterKey]
  )
  const teammateConditionals = useMemo(
    () =>
      coalesceTeammateConditionals(
        parentConditionals,
        teammateKey,
        mainCharacterKey
      ),
    [parentConditionals, teammateKey, mainCharacterKey]
  )

  return (
    <SetConditionalContext.Provider value={setConditional}>
      <ConditionalValuesContext.Provider value={teammateConditionals}>
        {children}
      </ConditionalValuesContext.Provider>
    </SetConditionalContext.Provider>
  )
}

function ListingOnlyFieldList({ reads }: { reads: Read<Tag>[] }) {
  // Fallback when a buff is in team listing but has no matching sheet field row.
  if (!reads.length) return null
  return (
    <TagFieldSourceContext.Provider value={listingBuffSource}>
      <FieldDisplayList>
        {reads.map((read, index) => (
          <TagFieldDisplay
            key={`${read.tag.sheet}:${read.tag.name}:${index}`}
            field={tagToTagField(read.tag)}
            calcRead={read}
            showZero={false}
          />
        ))}
      </FieldDisplayList>
    </TagFieldSourceContext.Provider>
  )
}

function coalesceTeammateConditionals(
  conditionals: readonly CondValue[],
  teammateKey: CharacterKey,
  mainCharacterKey: CharacterKey
) {
  // Include legacy dst=null ("All") so an already-on buff still shows as checked.
  // Prefer an explicit main dst when both exist; always display as main.
  const byCond = new Map<string, CondValue>()
  for (const conditional of conditionals) {
    if (!conditional.condValue) continue
    const shared = isSharedConditional(conditional.sheet, conditional.condKey)
    if (conditional.src !== (shared ? mainCharacterKey : teammateKey)) continue
    if (conditional.dst !== mainCharacterKey && conditional.dst !== null)
      continue
    const key = `${conditional.sheet}:${conditional.condKey}`
    const existing = byCond.get(key)
    if (!existing || conditional.dst === mainCharacterKey) {
      byCond.set(key, {
        ...conditional,
        src: teammateKey,
        dst: mainCharacterKey,
      })
    }
  }
  return [...byCond.values()]
}
