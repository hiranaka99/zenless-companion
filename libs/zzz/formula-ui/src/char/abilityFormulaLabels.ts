import type { CharacterKey, SkillKey } from '@zenless-companion/zzz/consts'
import type { Tag } from '@zenless-companion/zzz/formula'
import { i18n } from '@zenless-companion/zzz/i18n'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { parseAbilityFromTag } from '../abilityTag'
import { trans } from '../sheetTranslate'

type AbilityIdentity = NonNullable<ReturnType<typeof parseAbilityFromTag>>

function nameI18nKey(ability: AbilityIdentity): string {
  return `${ability.skill}.${ability.abilityKey}.name`
}

function hitParamString(
  charKey: CharacterKey,
  ability: AbilityIdentity
): string | undefined {
  if (!ability.hitIndex) return undefined
  const hit = ability.hitIndex.replace(/\D/g, '')
  const paramTranslated = i18n.t(
    `${ability.skill}.${ability.abilityKey}.params.${hit}`,
    {
      ns: `char_${charKey}_gen`,
      defaultValue: hit,
    }
  )
  return paramTranslated.trim() ? paramTranslated : undefined
}

function abilityNameString(
  charKey: CharacterKey,
  ability: AbilityIdentity
): string {
  const translated = i18n.t(nameI18nKey(ability), {
    ns: `char_${charKey}_gen`,
    defaultValue: '',
  })
  return translated || ability.abilityKey
}

function abilityDisplayNameNode(
  charKey: CharacterKey,
  ability: AbilityIdentity
): ReactNode {
  const name = abilityNameString(charKey, ability)
  if (name === ability.abilityKey) return name
  const [chg] = trans('char', charKey)
  return chg(nameI18nKey(ability))
}

/** Many hits start with the name of their ability, which labels show first. */
function withoutAbilityName(hit: string, name: string) {
  const own = [name, name.replace(/^.*[:：]\s*/, '')].find((text) =>
    `${hit} `.startsWith(`${text} `)
  )
  return own ? hit.slice(own.length).trim() : hit
}

/** What names a hit in a list of several abilities. */
export function abilityLabelParts(tag: Tag):
  | {
      skill: SkillKey
      name: string
      /** The skill, unless the name contains it */
      category: string | undefined
      hitLabel: string | undefined
    }
  | undefined {
  const ability = parseAbilityFromTag(tag)
  const charKey = tag.sheet as CharacterKey | undefined
  if (!ability || !charKey) return undefined
  const name = abilityNameString(charKey, ability)
  const category = i18n.t(`sheet:skills.${ability.skill}`)
  const hit = hitParamString(charKey, ability)
  return {
    skill: ability.skill,
    name,
    category: name.toLowerCase().includes(category.toLowerCase())
      ? undefined
      : category,
    hitLabel: (hit && withoutAbilityName(hit, name)) || undefined,
  }
}

/** Bundled / single ability row title (hit param or ability name). */
export function AbilityRowTitle({ tag }: { tag: Tag }) {
  const ability = parseAbilityFromTag(tag)
  const charKey = tag.sheet as CharacterKey | undefined
  if (!ability || !charKey) {
    console.error('[zzz-formula-ui] Ability formula tag missing row label', {
      tag,
    })
    return null
  }
  return (
    hitParamString(charKey, ability) ?? abilityDisplayNameNode(charKey, ability)
  )
}

/**
 * The title below the heading of its skill, so without a "Special Attack: ".
 * Waits for the names of the skill and the ability.
 */
export function MoveTitle({ tag }: { tag: Tag }) {
  const charKey = tag.sheet as CharacterKey
  const { t } = useTranslation(['sheet', `char_${charKey}_gen`])
  const ability = parseAbilityFromTag(tag)!
  const title =
    hitParamString(charKey, ability) ?? abilityNameString(charKey, ability)
  const skill = `${t(`sheet:skills.${ability.skill}`)}: `
  return title.startsWith(skill) ? title.slice(skill.length) : title
}
