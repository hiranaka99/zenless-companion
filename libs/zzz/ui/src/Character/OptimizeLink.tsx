import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { cn } from 'cn'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

/** Opens an Agent's Optimize page. It changes nothing, so it is never locked. */
export function OptimizeLink({
  characterKey,
  named = false,
  variant = 'outline',
  className,
}: {
  characterKey: CharacterKey
  /** Shows whose page it is, where "Optimize" alone could mean a search. */
  named?: boolean
  variant?: ComponentProps<typeof Button>['variant']
  className?: string
  /** No longer used. The link is high enough to tap by itself. */
  sx?: unknown
}) {
  const { t } = useTranslation(['page_characters', 'charNames_gen'])
  const name = t('optimizeLink.name', {
    name: t(`charNames_gen:${characterKey}`),
  })
  return (
    <Button asChild variant={variant} className={cn('h-11 md:h-10', className)}>
      <Link to={optimizeAddress(characterKey)} aria-label={name}>
        {named ? name : t('optimizeLink.text')}
      </Link>
    </Button>
  )
}
