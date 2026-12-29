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

type TalentSection =
  | (typeof coreAndPotentialKeys)[number]
  | keyof typeof mindscapeLevels

export function talentSheetElementLabel(key: TalentSection) {
  if (key === 'core') return 'Core'
  if (key === 'potential') return 'Potential'
  return `Mindscape ${mindscapeLevels[key]}`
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
  children,
}: {
  collapse: ReturnType<typeof useOptCategoryCollapse>
  sectionKey: OptFieldSectionKey
  children: ReactNode
}) {
  const collapsed = collapse?.isCollapsed(sectionKey)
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
      {children}
      {collapse && (
        <button
          type="button"
          aria-label={collapsed ? 'Expand section' : 'Collapse section'}
          className="-mr-1 ml-auto grid size-6 shrink-0 place-items-center rounded-sm text-muted-foreground outline-none hover:text-heading focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronDownIcon
            className={cn('size-4', !collapsed && 'rotate-180')}
          />
        </button>
      )}
    </li>
  )
}
