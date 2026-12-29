import { useStableValue } from '@zenless-companion/common/react-util'
import type { Document } from '@zenless-companion/game-opt/sheet-ui'
import {
  DocumentDisplay,
  DocumentGroupProvider,
} from '@zenless-companion/game-opt/sheet-ui'
import { commonDefIcon } from '@zenless-companion/zzz/assets/common'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { allSkillKeys } from '@zenless-companion/zzz/consts'
import { own } from '@zenless-companion/zzz/formula'
import { isValidElement, memo, type ReactNode, useMemo } from 'react'
import type { CatalogJoinedRow } from '../catalogListing'
import { abilityFieldsBySkillFromRows } from '../catalogRowField'
import {
  useCharCatalogRows,
  useSetupColumns,
  useZzzCalcContext,
} from '../hooks'
import {
  CharMechanicsSectionHeader,
  talentSheetElementIcon,
  talentSheetElementLabel,
} from '../optPanelSections'
import { isKitSheetSectionUnlocked } from '../teammate/teamBuffDocuments'
import { charSheets } from '../teamSheets'
import { st } from '../util'
import { allMindscapeSheetElementKeys, coreAndPotentialKeys } from './consts'
import { withoutEnhancedAbilities } from './sheetDocuments'
import { injectAbilityFieldsIntoSkillDocuments } from './skillDocuments'

function documentStartsSection(doc: Document): boolean {
  return (doc.type === 'text' || doc.type === 'fields') && doc.header != null
}

/** Split flat sheet documents into subsections */
function groupDocumentsBySection(documents: Document[]): Document[][] {
  const groups: Document[][] = []
  for (const doc of documents) {
    if (documentStartsSection(doc) || groups.length === 0) {
      groups.push([doc])
    } else {
      groups[groups.length - 1].push(doc)
    }
  }
  return groups
}

function TalentSheetDocuments({ documents }: { documents: Document[] }) {
  return (
    <DocumentGroupProvider heading="h4">
      <section className="flex flex-col gap-1.5 py-3 last:pb-0">
        {documents.map((document, i) => (
          <DocumentDisplay
            key={i}
            document={document}
            typoVariant="body2"
            collapse={document.type === 'text'}
          />
        ))}
      </section>
    </DocumentGroupProvider>
  )
}

/** The icon of a card is on its heading, so its sections go without it. */
function withoutIcon(document: Document, iconSrc: string): Document {
  if (document.type === 'conditional' || !document.header) return document
  const { icon } = document.header
  return isValidElement<{ src?: string }>(icon) && icon.props.src === iconSrc
    ? { ...document, header: { ...document.header, icon: null } }
    : document
}

function GroupedTalentSheetDocuments({
  documents,
  iconSrc,
}: {
  documents: Document[]
  iconSrc: string
}) {
  const groups = useMemo(
    () =>
      groupDocumentsBySection(
        documents.map((document) => withoutIcon(document, iconSrc))
      ),
    [documents, iconSrc]
  )
  return (
    <div className="divide-y">
      {groups.map((group, i) => (
        <TalentSheetDocuments key={i} documents={group} />
      ))}
    </div>
  )
}

function CharMechanicsSectionCard({
  iconSrc,
  title,
  children,
}: {
  iconSrc?: string
  title: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-lg bg-card px-4 py-3">
      <CharMechanicsSectionHeader iconSrc={iconSrc} title={title} />
      {children}
    </section>
  )
}

// The skill documents use only the ordered dimensions and their live tags.
// Compare these before constructing React titles. Values follow CalcContext.
function abilityStructure(rows: CatalogJoinedRow[]) {
  return JSON.stringify(
    rows.map(({ entry: { skill, abilityKey }, reads }) => [
      skill,
      abilityKey,
      Array.from(reads, ([dim, { tag }]) => [dim, tag]),
    ])
  )
}

export function CharMechanicsGroupedDisplay({
  charKey,
}: {
  charKey: CharacterKey
}) {
  const calc = useZzzCalcContext()
  const { rows } = useCharCatalogRows(charKey, calc)
  const abilities = useStableValue(
    useMemo(
      () => rows.filter(({ entry }) => entry.skill && entry.abilityKey),
      [rows]
    ),
    abilityStructure
  )
  const abilityFieldsBySkill = useMemo(
    () => abilityFieldsBySkillFromRows(abilities),
    [abilities]
  )

  const enhanced = (calc?.compute(own.char.potential).val ?? 0) >= 1
  const skillSections = useMemo(
    () =>
      allSkillKeys
        .map((skill) => {
          const allDocs = charSheets[charKey]![skill]?.documents ?? []
          const staticDocs = enhanced
            ? allDocs
            : withoutEnhancedAbilities(allDocs)
          const documents = injectAbilityFieldsIntoSkillDocuments(
            staticDocs,
            abilityFieldsBySkill[skill]
          )
          return { skill, documents }
        })
        .filter(({ documents }) => documents.length > 0),
    [abilityFieldsBySkill, charKey, enhanced]
  )

  const mindscape = calc?.compute(own.char.mindscape).val ?? 0
  const potentialHidden =
    !!calc && !!charSheets[charKey]!.potential?.hidden?.(calc)
  const cards = useMemo(() => {
    const cards: MechanicsCard[] = [
      ...skillSections.map(({ skill, documents }) => ({
        key: skill,
        weight: documentsWeight(documents),
        node: (
          <CharMechanicsSectionCard
            key={skill}
            iconSrc={commonDefIcon(`${skill}Flat`)}
            title={st(`skills.${skill}`)}
          >
            <GroupedTalentSheetDocuments
              documents={documents}
              iconSrc={commonDefIcon(`${skill}Flat`)}
            />
          </CharMechanicsSectionCard>
        ),
      })),
      ...coreAndPotentialKeys.flatMap((sheetKey) => {
        const element = charSheets[charKey]![sheetKey]
        if (!element?.documents.length) return []
        if (sheetKey === 'potential' && potentialHidden) return []
        return [
          {
            key: sheetKey,
            weight: documentsWeight(element.documents),
            node: (
              <CharMechanicsSectionCard
                key={sheetKey}
                iconSrc={talentSheetElementIcon(sheetKey)}
                title={talentSheetElementLabel(sheetKey)}
              >
                <GroupedTalentSheetDocuments
                  documents={element.documents}
                  iconSrc={talentSheetElementIcon(sheetKey)}
                />
              </CharMechanicsSectionCard>
            ),
          },
        ]
      }),
    ]
    const mindscapes = allMindscapeSheetElementKeys.map((sheetKey) => {
      const documents = charSheets[charKey]![sheetKey]?.documents ?? []
      return {
        sheetKey,
        documents: isKitSheetSectionUnlocked(sheetKey, mindscape)
          ? documents
          : documents.filter((doc) => doc.type === 'text'),
      }
    })
    const mindscapeDocs = mindscapes.flatMap(({ documents }) => documents)
    if (mindscapeDocs.length)
      cards.push({
        key: 'mindscapes',
        weight: documentsWeight(mindscapeDocs),
        node: (
          <CharMechanicsSectionCard key="mindscapes" title={st('mindscapes')}>
            <div className="divide-y">
              {mindscapes.flatMap(({ sheetKey, documents }) =>
                groupDocumentsBySection(documents).map((group, i) => (
                  <TalentSheetDocuments
                    key={`${sheetKey}_${i}`}
                    documents={group}
                  />
                ))
              )}
            </div>
          </CharMechanicsSectionCard>
        ),
      })

    return cards
  }, [skillSections, charKey, mindscape, potentialHidden])
  return <MechanicsColumns cards={cards} />
}

type MechanicsCard = { key: string; weight: number; node: ReactNode }

/** Narrowest a column of mechanics cards may get before dropping a column. */
const MECHANICS_MIN_COLUMN_PX = 520
/** The same between columns as between cards. */
const MECHANICS_GAP_PX = 16

/** Rough height of a run of documents: one line each, plus one per field. */
function documentsWeight(documents: Document[]): number {
  return documents.reduce((sum, doc) => {
    const fields =
      doc.type === 'fields'
        ? doc.fields.length
        : doc.type === 'conditional'
          ? (doc.conditional.fields?.length ?? 0)
          : 0
    return sum + 1 + fields
  }, 0)
}

/**
 * Lays the mechanics cards out in as many columns as the width allows, read
 * top to bottom then left to right. Cards are cut into runs of roughly equal
 * estimated height; the split depends only on the column count, so expanding
 * a description never moves a card to another column.
 */
const MechanicsColumns = memo(function MechanicsColumns({
  cards,
}: {
  cards: MechanicsCard[]
}) {
  const { ref, count } = useSetupColumns(
    MECHANICS_MIN_COLUMN_PX,
    MECHANICS_GAP_PX
  )
  const columns = useMemo(() => {
    const groups = Math.min(count, cards.length) || 1
    const target = cards.reduce((sum, card) => sum + card.weight, 0) / groups
    const result: MechanicsCard[][] = [[]]
    let height = 0
    for (const card of cards) {
      const current = result[result.length - 1]
      // Start the next column once adding this card overshoots the target
      // by more than stopping short of it would undershoot.
      if (
        result.length < groups &&
        current.length &&
        Math.abs(height + card.weight - target) > Math.abs(height - target)
      ) {
        result.push([card])
        height = card.weight
      } else {
        current.push(card)
        height += card.weight
      }
    }
    return result
  }, [cards, count])
  return (
    <div
      ref={ref}
      className="grid items-start"
      style={{
        gap: MECHANICS_GAP_PX,
        gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
      }}
    >
      {columns.map((column) => (
        <div
          key={column[0]?.key ?? 'empty'}
          className="flex flex-col"
          style={{ gap: MECHANICS_GAP_PX }}
        >
          {column.map((card) => card.node)}
        </div>
      ))}
    </div>
  )
})
