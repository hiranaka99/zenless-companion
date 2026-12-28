import {
  type ResolvedTargetHit,
  TargetHitLabel,
  useResolvedOptTarget,
} from '@zenless-companion/zzz/formula-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Checkbox } from '@zenless-companion/zzz/kit/checkbox'
import { Input } from '@zenless-companion/zzz/kit/input'
import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useDraft } from '../useDraft'
import { HitOptions } from './HitOptions'
import { useEditHit, type useHitIssues } from './useTargetHits'

/** What an element of a row has as `data-control`, to find it for the focus. */
export type RowControl = 'count' | 'up' | 'down' | 'remove'

/** A hit in the list of a target. A single one only has its options. */
export function HitRow({
  hit,
  index,
  last,
  issue,
  onMove,
  onRemove,
}: {
  hit: ResolvedTargetHit
  index: number
  last: boolean
  issue: ReturnType<typeof useHitIssues>['issues'][number]
  onMove: (to: number) => void
  onRemove: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const { several, enemyStunned } = useResolvedOptTarget()
  const editHit = useEditHit(index)
  const number = index + 1
  const stunnedId = useId()
  return (
    <li className="flex flex-wrap items-center gap-2 border-t py-3 last:border-b">
      <div className="min-w-0 flex-[1_1_14rem]">
        <TargetHitLabel hit={hit} />
        {issue && (
          <p className="text-destructive text-sm">{t(`hitList.${issue}`)}</p>
        )}
      </div>
      {several && (
        <div className="flex items-center">
          <span aria-hidden className="mr-1.5">
            ×
          </span>
          <CountField
            label={t('hitList.count', { number })}
            count={hit.count}
            onChange={(count) => editHit(() => ({ count }))}
          />
          <RowButton
            control="up"
            label={t('hitList.moveUp', { number })}
            disabled={!index}
            onClick={() => onMove(index - 1)}
          >
            <ArrowUpIcon />
          </RowButton>
          <RowButton
            control="down"
            label={t('hitList.moveDown', { number })}
            disabled={last}
            onClick={() => onMove(index + 1)}
          >
            <ArrowDownIcon />
          </RowButton>
          <RowButton
            control="remove"
            label={t('hitList.remove', { number })}
            onClick={onRemove}
          >
            <Trash2Icon />
          </RowButton>
        </div>
      )}
      <div className="flex basis-full flex-wrap items-center gap-2 empty:hidden">
        {several && (
          <div className="mr-2 flex min-h-11 items-center gap-2">
            <Checkbox
              id={stunnedId}
              aria-label={t('hitList.stunnedOfHit', { number })}
              checked={hit.stunned ?? enemyStunned}
              onCheckedChange={(stunned) =>
                editHit(() => ({ stunned: stunned === true }))
              }
            />
            <label htmlFor={stunnedId} className="py-3">
              {t('hitList.stunned')}
            </label>
          </div>
        )}
        <HitOptions hit={hit} index={index} damageOnly={several} />
      </div>
    </li>
  )
}

function RowButton({
  control,
  label,
  disabled,
  onClick,
  children,
}: {
  control: RowControl
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      data-control={control}
      variant="ghost"
      size="icon"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="size-11"
    >
      {children}
    </Button>
  )
}

/** Anything but a count goes back to the saved one. */
function CountField({
  label,
  count,
  onChange,
}: {
  label: string
  count: number
  onChange: (count: number) => void
}) {
  const draft = useDraft(
    String(count),
    (text) => {
      const next = Number(text.replace(',', '.'))
      return next > 0 && Number.isFinite(next) ? String(next) : undefined
    },
    (text) => onChange(Number(text))
  )
  return (
    <Input
      {...draft}
      data-control="count"
      aria-label={label}
      inputMode="decimal"
      autoComplete="off"
      onFocus={({ target }) => target.select()}
      className="h-11 w-20 text-right tabular-nums"
    />
  )
}
