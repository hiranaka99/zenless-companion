import { ImgIcon } from '@zenless-companion/common/ui'
import { shouldShowDevComponents } from '@zenless-companion/common/util'
import type { Read } from '@zenless-companion/game-opt/engine'
import { useSetDebugTarget } from '@zenless-companion/game-opt/formula-ui'
import { commonDefIcon } from '@zenless-companion/zzz/assets/common'
import {
  type CharacterKey,
  elementalData,
  isSkillKey,
} from '@zenless-companion/zzz/consts'
import type {
  Calculator,
  FormulaRef,
  Tag,
} from '@zenless-companion/zzz/formula'
import {
  isGenericDmgInstName,
  isMember,
  lookupFormulaRef,
} from '@zenless-companion/zzz/formula'
import { cn } from 'cn'
import { CircleQuestionMarkIcon } from 'lucide-react'
import { memo, type ReactNode, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { isAbilityFormulaTag } from './abilityTag'
import { withLiveAttribute } from './catalogListing'
import { abilityLabelParts } from './char/abilityFormulaLabels'
import type { TalentSheetElementKey } from './char/consts'
import { damageTypeKeysMap } from './char/util'
import { attributeTextClass } from './components/AttributeText'
import { TagTitle } from './components/TagTitle'
import {
  dynamicAttribute,
  hasDynamicAttribute,
  useDynamicAttribute,
} from './hooks/useDynamicAttribute'
import type { useOptCategoryCollapse } from './hooks/useOptCategoryCollapse'
import {
  OptCollapsibleSectionHeader,
  talentSheetElementIcon,
  talentSheetElementLabel,
} from './optPanelSections'
import { readTeamSheets } from './teamSheets'
import { st } from './util'

export const OptTargetSelectedLabel = memo(function OptTargetSelectedLabel({
  formulaRef,
  attribute,
  inline = false,
}: {
  formulaRef: FormulaRef
  /** The live target's attribute, for hits whose attribute depends on the member */
  attribute?: Tag['attribute']
  inline?: boolean
}) {
  const looked = lookupFormulaRef(formulaRef)
  if (!looked) return null
  const tag = withLiveAttribute(looked, attribute)
  if (isAbilityFormulaTag(tag)) {
    return <AbilityOptTargetLabel tag={tag} inline={inline} />
  }
  // A saved target can be displayed outside its team's calculator provider.
  if (isMember(formulaRef.sheet) && !isGenericDmgInstName(formulaRef.name))
    readTeamSheets([formulaRef.sheet], [])
  return <TagTitle tag={tag} />
})

/** The picker already has the team's sheets. Share translation and
 * attribute subscriptions across hits and keep authored titles for non-ability rows. */
export function useTargetOptionLabel(key: CharacterKey, calc?: Calculator) {
  // Resolves the ability names that `abilityLabelParts` reads
  useTranslation(`char_${key}_gen`)
  const dynamic = useMemo(
    () => (calc ? dynamicAttribute(key, calc) : undefined),
    [key, calc]
  )
  return useCallback(
    (ref: FormulaRef, live?: Tag['attribute']) => {
      const looked = lookupFormulaRef(ref)
      if (!looked) return null
      const tag = withLiveAttribute(looked, live)
      const parts = abilityLabelParts(tag)
      if (!parts) return <TagTitle tag={tag} />
      const attribute =
        tag.sheet === key && hasDynamicAttribute(tag) ? dynamic : undefined
      const variant = attribute ?? tag.attribute
      // The picker's headings name the skill
      const details = [
        attribute && elementalData[attribute],
        tag.damageType2 && damageTypeKeysMap[tag.damageType2],
      ]
        .filter(Boolean)
        .join(' · ')
      return (
        <span className={variant ? attributeTextClass[variant] : undefined}>
          {parts.name}
          {parts.hitLabel && (
            <>
              {' · '}
              <strong>{parts.hitLabel}</strong>
            </>
          )}
          {details && <small>{details}</small>}
        </span>
      )
    },
    [key, dynamic]
  )
}

function AbilityOptTargetLabel({
  tag,
  inline = false,
}: {
  tag: Tag
  /** Single-line layout for compact button titles. */
  inline?: boolean
}) {
  // A saved target can render before its character sheet loads the ability names.
  useTranslation([`char_${tag.sheet}_gen`, 'sheet'])
  const dynamic = useDynamicAttribute(tag)
  const parts = abilityLabelParts(tag)
  if (!parts) {
    console.error(
      '[zzz-formula-ui] AbilityOptTargetLabel: tag missing ability identity',
      { tag }
    )
    return null
  }

  const variant = dynamic ?? tag.attribute
  const { skill, name } = parts
  const kind = [dynamic && elementalData[dynamic], parts.category]
    .filter(Boolean)
    .join(' · ')
  const hit = [
    parts.hitLabel,
    tag.damageType2 && damageTypeKeysMap[tag.damageType2],
  ]
    .filter(Boolean)
    .join(' · ')
  const iconSize = inline ? 1.1 : 1.25
  const color = variant && attributeTextClass[variant]

  if (inline) {
    return (
      <span
        className={cn(
          'inline-flex min-w-0 items-center gap-1.5 overflow-hidden text-sm',
          color
        )}
      >
        <ImgIcon src={commonDefIcon(`${skill}Flat`)} size={iconSize} />
        {/* Runs on over several lines on phones, without the category. The
            separator then stays with the name. */}
        <span className="min-w-0 whitespace-normal [overflow-wrap:anywhere] sm:flex">
          <span className="min-w-0 sm:line-clamp-1">
            {name}
            {kind && (
              <span className="hidden text-muted-foreground sm:inline">
                {` · ${kind}`}
              </span>
            )}
          </span>
          {hit && (
            <span className="text-foreground sm:max-w-[65%] sm:shrink-0">
              {`\u00a0· ${hit}`}
            </span>
          )}
        </span>
      </span>
    )
  }

  const details = [kind, hit].filter(Boolean).join(' · ')
  return (
    <div className={cn('flex min-w-0 items-center gap-2', color)}>
      <ImgIcon src={commonDefIcon(`${skill}Flat`)} size={iconSize} />
      <div className="flex min-w-0 flex-col text-sm [overflow-wrap:anywhere]">
        <span>{name}</span>
        {details && (
          <span className="text-[0.8125rem] text-muted-foreground">
            {details}
          </span>
        )}
      </div>
    </div>
  )
}

export function OptTargetCategorySectionHeader({
  category,
  collapse,
  headings,
  children,
}: {
  children?: ReactNode
  collapse: ReturnType<typeof useOptCategoryCollapse>
  category: TalentSheetElementKey
  headings?: boolean
}) {
  const skill = isSkillKey(category)
  const icon = skill
    ? commonDefIcon(`${category}Flat`)
    : talentSheetElementIcon(category)
  return (
    <OptCollapsibleSectionHeader
      sectionKey={category}
      collapse={collapse}
      headings={headings}
      title={
        <>
          {icon && <ImgIcon src={icon} size={1.25} />}
          {skill ? st(`skills.${category}`) : talentSheetElementLabel(category)}
        </>
      }
    >
      {children}
    </OptCollapsibleSectionHeader>
  )
}

/** Dev help icon: opens `DebugReadModal` for the current optimization target. */
export function OptTargetDebugHelp({
  tag,
  calcRead,
}: {
  tag: Tag
  calcRead?: Read<Tag>
}) {
  const setDebugTarget = useSetDebugTarget()

  if (!shouldShowDevComponents || !calcRead) return null

  return (
    <CircleQuestionMarkIcon
      aria-label="Debug optimization target formula"
      onClick={(e) => {
        e.stopPropagation()
        setDebugTarget?.(calcRead, tag)
      }}
      className="size-5 shrink-0 cursor-pointer"
    />
  )
}
