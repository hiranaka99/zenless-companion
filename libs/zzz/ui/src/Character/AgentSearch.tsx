import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import { cn } from 'cn'
import { SearchIcon, XIcon } from 'lucide-react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'

export function AgentSearch({
  value,
  onChange,
  onSubmit,
  inputRef,
  autoFocus,
  className,
}: {
  value: string
  onChange: (value: string) => void
  /** On Enter */
  onSubmit?: () => void
  inputRef: RefObject<HTMLInputElement | null>
  autoFocus?: boolean
  className?: string
}) {
  const { t } = useTranslation(['page_characters', 'page_wengine'])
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
        onKeyDown={(event) => {
          // Enter also accepts a word from an input method, which isn't a choice.
          if (event.key === 'Enter' && !event.nativeEvent.isComposing)
            onSubmit?.()
        }}
        aria-label={label}
        placeholder={label}
        className="h-11 pr-11 pl-9 md:h-9"
      />
      {value && (
        <Button
          variant="ghost"
          aria-label={t('page_wengine:inventory.clearSearch')}
          onClick={() => {
            onChange('')
            inputRef.current?.focus()
          }}
          className="absolute top-0 right-0 size-11 md:size-9"
        >
          <XIcon />
        </Button>
      )}
    </div>
  )
}
