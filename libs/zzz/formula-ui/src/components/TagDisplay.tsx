import { SqBadge } from '@zenless-companion/common/ui'
import type { Tag } from '@zenless-companion/zzz/formula'
import { AttributeName } from '@zenless-companion/zzz/ui/character'
import { damageTypeKeysMap, getDmgType } from '../char/util'
import { isLuminize } from '../hooks/useDynamicAttribute'
import { TagTitle } from './TagTitle'

export function TagDisplay({
  tag,
  showPercent,
}: {
  tag: Tag
  showPercent?: boolean
}) {
  return <TagTitle tag={tag} showPercent={showPercent} includeCond />
}

export function FullTagDisplay({ tag }: { tag: Tag }) {
  return (
    <>
      <TagDisplay tag={tag} />
      {getDmgType(tag).map((dmgType) => (
        <SqBadge key={dmgType}>{damageTypeKeysMap[dmgType]}</SqBadge>
      ))}
      {tag.attribute && !isLuminize(tag) && (
        <SqBadge color={tag.attribute}>
          <AttributeName attribute={tag.attribute} />
        </SqBadge>
      )}
    </>
  )
}
