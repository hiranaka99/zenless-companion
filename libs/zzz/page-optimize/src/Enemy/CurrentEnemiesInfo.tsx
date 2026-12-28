import { Button } from '@zenless-companion/zzz/kit/button'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FightBuff } from './currentPeriods'
import type { CurrentEnemies } from './useCurrentEnemies'

/** The buffs that the same fights have, those of every fight first. */
function byFights(buffs: FightBuff[]) {
  const groups = new Map([['', [] as FightBuff[]]])
  for (const buff of buffs) {
    const fights = buff.fights.join(', ')
    groups.set(fights, [...(groups.get(fights) ?? []), buff])
  }
  return [...groups].filter(([, shared]) => shared.length)
}

/**
 * What the list of enemies can't show about the current fights: their buffs,
 * and whether they are missing. The texts come from a host, so they are only
 * ever rendered as text.
 */
export function CurrentEnemiesInfo({
  modeBuffs,
  loading,
  missing,
}: Omit<CurrentEnemies, 'sections'>) {
  const { t } = useTranslation('page_optimize')
  const id = useId()
  const [open, setOpen] = useState(false)
  return (
    <>
      <p
        aria-live="polite"
        className="shrink-0 text-muted-foreground text-sm empty:hidden"
      >
        {loading
          ? t('enemyPicker.currentLoading')
          : missing.length
            ? t('enemyPicker.currentMissing', { modes: missing.join(', ') })
            : null}
      </p>
      {!!modeBuffs.length && (
        <Button
          variant="ghost"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen(!open)}
          className="-ml-3 min-h-11 self-start"
        >
          {t('enemyPicker.buffs')}
          <ChevronDownIcon
            aria-hidden
            className={cn('transition-transform', open && 'rotate-180')}
          />
        </Button>
      )}
      {open && !!modeBuffs.length && (
        <section
          id={id}
          aria-label={t('enemyPicker.buffs')}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Lets the keyboard scroll it.
          tabIndex={0}
          className="max-h-[45%] shrink-0 overflow-y-auto border-y py-3 text-sm [overflow-wrap:anywhere]"
        >
          <p className="text-muted-foreground">{t('enemyPicker.buffsNote')}</p>
          {modeBuffs.map(({ mode, title, buffs }) => (
            <div key={mode} className="mt-3">
              <h3 className="font-semibold text-base">{title}</h3>
              {byFights(buffs).map(([fights, shared]) => (
                <div key={fights} className="mt-2">
                  {fights && (
                    <p className="font-semibold text-muted-foreground">
                      {fights}
                    </p>
                  )}
                  {shared.map(({ title, text }) => (
                    <div key={`${title}\n${text}`} className="mb-2">
                      {title && <p className="font-semibold">{title}</p>}
                      <p className="whitespace-pre-line">{text}</p>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </section>
      )}
    </>
  )
}
