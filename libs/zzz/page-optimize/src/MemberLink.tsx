import type { CharacterKey } from '@zenless-companion/zzz/consts'
import { Button } from '@zenless-companion/zzz/kit/button'
import { optimizeAddress } from '@zenless-companion/zzz/util'
import { cn } from 'cn'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

/** Opens the Optimize page of another Agent in the squad. */
export function MemberLink({
  characterKey,
  named = false,
  className,
}: {
  characterKey: CharacterKey
  /** Shows whose page it is, where "Optimize" alone could mean a search. */
  named?: boolean
  className?: string
}) {
  const { t } = useTranslation(['page_characters', 'charNames_gen'])
  const name = t('optimizeLink.name', {
    name: t(`charNames_gen:${characterKey}`),
  })
  return (
    <Button
      asChild
      variant="link"
      className={cn('min-h-11 whitespace-normal px-0 text-left', className)}
    >
      <Link to={optimizeAddress(characterKey)} aria-label={name}>
        {named ? name : t('optimizeLink.text')}
      </Link>
    </Button>
  )
}
