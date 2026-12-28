import { Input } from '@zenless-companion/zzz/kit/input'
import { cn } from 'cn'
import { SearchIcon } from 'lucide-react'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'

export function AgentSearch({
  value,
  onChange,
  inputRef,
  autoFocus,
  className,
}: {
  value: string
  onChange: (value: string) => void
  inputRef?: Ref<HTMLInputElement>
  autoFocus?: boolean
  className?: string
}) {
  const { t } = useTranslation('page_characters')
  const label = t('characterName')
  return (
    <div className={cn('relative min-w-0 flex-1', className)}>
      <SearchIcon
        aria-hidden
        className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={inputRef}
        autoFocus={autoFocus}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        placeholder={label}
        className="h-11 pl-9 md:h-9"
      />
    </div>
  )
}
