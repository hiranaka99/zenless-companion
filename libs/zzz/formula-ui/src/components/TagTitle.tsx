import { evalIfFunc } from '@zenless-companion/common/util'
import { elementalData } from '@zenless-companion/zzz/consts'
import { Read, type Tag } from '@zenless-companion/zzz/formula'
import { registerEnglish } from '@zenless-companion/zzz/i18n'
import { Translate } from '@zenless-companion/zzz/i18n/translate'
import { isValidElement, type ReactNode, useMemo } from 'react'
import supportTargets from '../../../localization/assets/locales/en/supportTargets.json'
import { isAbilityFormulaTag } from '../abilityTag'
import { AbilityRowTitle, MoveTitle } from '../char/abilityFormulaLabels'
import { getCondMap, tagFieldSubset } from '../char/tagFieldMap'
import { isLuminize, useDynamicAttribute } from '../hooks/useDynamicAttribute'
import { useZzzCalcContext } from '../hooks/useZzzCalcContext'
import { sheetRevision } from '../teamSheets'
import { AttributeText } from './AttributeText'
import { TagLabel } from './TagLabel'

registerEnglish({ supportTargets })

/** Whether a field's title is made from its tag, instead of written for it. */
export function isTagTitleElement(node: ReactNode): boolean {
  return isValidElement(node) && node.type === TagTitle
}

/** Hand-written sheet / CharBase title; skip titles that are themselves TagTitle. */
function authoredSheetTitle(tag: Tag): ReactNode | undefined {
  for (const field of tagFieldSubset(tag)) {
    // Both the untyped and selected Sharp labels match the same lookup.
    if (
      tag.name === 'sharpDmgInst' &&
      tag.damageType1 &&
      !field.fieldRef['damageType1']
    )
      continue
    const title = field.title
    if (title == null || isTagTitleElement(title)) continue
    return title
  }
  return undefined
}

function TagTitleContent({
  tag,
  showPercent,
  includeCond = false,
  belowSkill,
}: {
  tag: Tag
  showPercent?: boolean
  includeCond?: boolean
  belowSkill?: boolean
}) {
  const calc = useZzzCalcContext(includeCond && tag.qt === 'cond')
  const revision = sheetRevision
  const ability = isAbilityFormulaTag(tag)
  // Lazy sheet registration changes the authored title map.
  const ownedTitle = useMemo(
    () => (ability ? undefined : authoredSheetTitle(tag)),
    [ability, tag, revision]
  )
  if (
    tag.sheet &&
    (tag.name === 'supportGrant' || tag.name === 'supportProgress')
  )
    return <Translate ns="supportTargets" key18={tag.sheet} />
  if (ability)
    return belowSkill ? <MoveTitle tag={tag} /> : <AbilityRowTitle tag={tag} />
  if (ownedTitle) return ownedTitle

  if (includeCond && tag.qt === 'cond' && tag.q && tag.sheet && calc) {
    const cond = getCondMap().get(`${tag.sheet}:${tag.q}`)
    if (cond)
      return evalIfFunc(
        cond.label,
        calc,
        calc.compute(new Read(tag, 'max')).val
      )
  }

  return <TagLabel tag={tag} showPercent={showPercent} />
}

/** Unified tag → label for field rows, TagDisplay, and catalog titles. */
export function TagTitle({
  tag,
  showPercent,
  includeCond = false,
  belowSkill,
}: {
  tag: Tag
  showPercent?: boolean
  includeCond?: boolean
  /** Whether a heading above names the skill, which the title then leaves out. */
  belowSkill?: boolean
}) {
  const dynamic = useDynamicAttribute(tag)
  // The sheet title resolves and colors the stored hits. The catalog's
  // Lumiflux tag is only their saved identity, even outside a squad.
  if (isLuminize(tag)) return <TagTitleContent tag={tag} />
  // Match CharBase's generic damage title without changing the saved read.
  const generic = dynamic && tag.name === 'standardDmgInst'
  return (
    <AttributeText attribute={dynamic ?? tag.attribute ?? undefined}>
      {dynamic && !generic && `${elementalData[dynamic]} · `}
      <TagTitleContent
        tag={generic ? { ...tag, et: 'own', attribute: dynamic } : tag}
        showPercent={showPercent}
        includeCond={includeCond}
        belowSkill={belowSkill}
      />
    </AttributeText>
  )
}
