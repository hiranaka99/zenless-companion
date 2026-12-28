import type { Tag } from '@zenless-companion/zzz/formula'
import { AttributeName } from '@zenless-companion/zzz/ui/character'
import { cn } from 'cn'
import type { ReactNode } from 'react'
import { damageTypeKeysMap, getDmgType } from '../char/util'
import { isLuminize } from '../hooks/useDynamicAttribute'
import { attributeTextClass } from './AttributeText'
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
        <Badge key={dmgType}>{damageTypeKeysMap[dmgType]}</Badge>
      ))}
      {tag.attribute && !isLuminize(tag) && (
        <Badge className={attributeTextClass[tag.attribute]}>
          <AttributeName attribute={tag.attribute} />
        </Badge>
      )}
    </>
  )
}

function Badge({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'whitespace-nowrap rounded-sm bg-accent px-1.5 font-medium text-[0.8125rem] text-accent-foreground',
        className
      )}
    >
      {children}
    </span>
  )
}
