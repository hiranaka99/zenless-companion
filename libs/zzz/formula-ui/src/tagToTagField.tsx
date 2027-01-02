import type { Field, TagField } from '@zenless-companion/game-opt/sheet-ui'
import type { Tag } from '@zenless-companion/zzz/formula'
import type { ReactNode } from 'react'
import { TagTitle } from './components/TagTitle'
import { st } from './sheetTranslate'

export function tagToTagField(
  tag: Tag,
  title: ReactNode = <TagTitle tag={tag} />
): TagField {
  return {
    title,
    // Easy to mistake for Energy Regen, so every row says that it isn't (#773)
    ...(tag.q === 'enerGenRate_' && { subtitle: enerGenRateNote }),
    fieldRef: tag,
  }
}

/** `tag` is an entry of `buffs` or `formulas` of the sheet, which the game's generic stat title describes */
export const fieldForBuff = (tag: Tag) => tagToTagField(tag)

export const durationField = (fieldValue: ReactNode): Field => ({
  title: st('duration'),
  fieldValue,
})

export const cooldownField = (fieldValue: ReactNode): Field => ({
  title: st('cd'),
  fieldValue,
})

const enerGenRateNote = (
  <>
    {' '}
    <span className="text-[0.8125rem] text-muted-foreground">
      {st('enerGenRateNote')}
    </span>
  </>
)
