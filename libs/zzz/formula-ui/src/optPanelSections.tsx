import { ImgIcon } from '@zenless-companion/common/ui'
import {
  commonDefIcon,
  mindscapeDefIcon,
} from '@zenless-companion/zzz/assets/common'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { type coreAndPotentialKeys, mindscapeLevels } from './char/consts'
import type {
  OptFieldSectionKey,
  useOptCategoryCollapse,
} from './hooks/useOptCategoryCollapse'
import { st } from './util'

type TalentSection =
  | (typeof coreAndPotentialKeys)[number]
  | keyof typeof mindscapeLevels

export function talentSheetElementLabel(key: TalentSection) {
  if (key === 'core' || key === 'potential') return st(`sections.${key}`)
  return st('sections.mindscape', { level: mindscapeLevels[key] })
}

export function talentSheetElementIcon(key: TalentSection) {
  if (key === 'core' || key === 'potential') return commonDefIcon('coreFlat')
  return mindscapeDefIcon(mindscapeLevels[key])
}

export function CharMechanicsSectionHeader({
  iconSrc,
  title,
  detail,
  wrap = false,
}: {
  wrap?: boolean
  iconSrc?: string
  title: ReactNode
  detail?: ReactNode
}) {
  return (
    <div className={cn('flex items-center gap-x-2', wrap && 'flex-wrap')}>
      {iconSrc && <ImgIcon src={iconSrc} size={1.5} />}
      <h3 className="font-display text-2xl text-heading leading-tight">
        {title}
      </h3>
      {detail && (
        <div className="ml-auto text-muted-foreground text-sm">{detail}</div>
      )}
    </div>
  )
}

export function OptCollapsibleSectionHeader({
  sectionKey,
  collapse,
  title,
  headings,
  children,
}: {
  collapse: ReturnType<typeof useOptCategoryCollapse>
  sectionKey: OptFieldSectionKey
  title: ReactNode
  /** Whether the section belongs in the outline of the page */
  headings?: boolean
  /** Beside the title */
  children?: ReactNode
}) {
  const collapsed = collapse?.isCollapsed(sectionKey)
  const Heading = headings ? 'h3' : 'div'
  const heading = 'flex items-center gap-2'
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the button inside takes the keyboard
    <li
      className={cn(
        '@container flex min-h-9 items-center gap-2 pt-2 font-semibold text-heading text-sm',
        collapse
          ? 'cursor-pointer pointer-coarse:min-h-11'
          : 'sticky top-0 z-[1] bg-background'
      )}
      onClick={
        collapse
          ? (e) => {
              e.stopPropagation()
              collapse.toggleCollapsed(sectionKey)
            }
          : undefined
      }
    >
      <Heading className={heading}>
        {collapse ? (
          // Its click also reaches the row, which answers it.
          <button
            type="button"
            aria-expanded={!collapsed}
            className={cn(
              heading,
              'min-h-6 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
            )}
          >
            {title}
          </button>
        ) : (
          title
        )}
      </Heading>
      {children}
      {collapse && (
        <span
          aria-hidden
          className="-mr-1 ml-auto grid size-6 shrink-0 place-items-center text-muted-foreground"
        >
          <ChevronDownIcon
            className={cn('size-4', !collapsed && 'rotate-180')}
          />
        </span>
      )}
    </li>
  )
}
