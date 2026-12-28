import {
  type AttributeKey,
  allAttributeKeys,
  elementalData,
} from '@zenless-companion/zzz/consts'
import type { EnemyStatsTag, TeamEnemyStat } from '@zenless-companion/zzz/db'
import { isResKey, resKeys } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import { Input } from '@zenless-companion/zzz/kit/input'
import type { EnemyResKey } from '@zenless-companion/zzz/stats/enemies'
import { cn } from 'cn'
import { Trash2Icon } from 'lucide-react'
import { type ChangeEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { attributeText } from '../StatDropdowns'

export type EnemyResCell = {
  index: number
  value: number
}

export type EnemyResRow = {
  attribute: AttributeKey
  cells: Partial<Record<EnemyResKey, EnemyResCell>>
}

export type IndexedEnemyStat = {
  index: number
  stat: TeamEnemyStat
}

/**
 * Splits `enemyStats` into per-Attribute RES rows for the compact table and
 * everything else (No-Attribute RES, non-RES debuffs, and any extra duplicate
 * rows for the same `(q, attribute)` pair so none are hidden or lost).
 */
export function partitionEnemyStats(enemyStats: readonly TeamEnemyStat[]): {
  resRows: EnemyResRow[]
  otherStats: IndexedEnemyStat[]
} {
  const byAttribute = new Map<
    AttributeKey,
    Partial<Record<EnemyResKey, EnemyResCell>>
  >()
  const otherStats: IndexedEnemyStat[] = []

  enemyStats.forEach((stat, index) => {
    const { q, attribute } = stat.tag
    if (isResKey(q) && attribute) {
      let cells = byAttribute.get(attribute)
      if (!cells) {
        cells = {}
        byAttribute.set(attribute, cells)
      }
      if (!cells[q]) {
        cells[q] = { index, value: stat.value }
        return
      }
    }
    otherStats.push({ index, stat })
  })

  const resRows: EnemyResRow[] = []
  for (const attribute of allAttributeKeys) {
    const cells = byAttribute.get(attribute)
    if (cells) resRows.push({ attribute, cells })
  }

  return { resRows, otherStats }
}

const rowIndices = (cells: Partial<Record<EnemyResKey, EnemyResCell>>) =>
  new Set(
    resKeys.flatMap((q) => {
      const cell = cells[q]
      return cell ? [cell.index] : []
    })
  )

export function EnemyResTable({
  rows,
  onSetStat,
  onRemoveRow,
}: {
  rows: readonly EnemyResRow[]
  onSetStat: (tag: EnemyStatsTag, value: number | null, index?: number) => void
  onRemoveRow: (indices: ReadonlySet<number>) => void
}) {
  const { t } = useTranslation('page_optimize')
  return (
    <table
      aria-label={t('enemyResTable.label')}
      className="w-full table-fixed border-collapse text-sm"
    >
      <colgroup>
        <col className="w-20" />
        <col />
        <col />
        <col />
        <col className="w-11" />
      </colgroup>
      <thead>
        <tr className="text-muted-foreground">
          <th scope="col" className="py-2 text-left align-bottom font-normal">
            {t('enemyResTable.attribute')}
          </th>
          {resKeys.map((q) => (
            <th
              key={q}
              scope="col"
              title={t(`enemyPicker.${q}`)}
              className="px-1 py-2 text-right align-bottom font-normal"
            >
              {t(`enemyResTable.columns.${q}`)}
            </th>
          ))}
          <th scope="col">
            <span className="sr-only">{t('enemyResTable.actions')}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ attribute, cells }) => (
          <tr key={attribute} className="border-t">
            <th
              scope="row"
              className={cn(
                'whitespace-nowrap text-left font-semibold',
                attributeText[attribute]
              )}
            >
              {elementalData[attribute]}
            </th>
            {resKeys.map((q) => {
              const cell = cells[q]
              return (
                <td key={q} className="p-1">
                  <ResCellInput
                    value={cell?.value}
                    ariaLabel={t('enemyResTable.cellLabel', {
                      attribute: elementalData[attribute],
                      stat: t(`enemyPicker.${q}`),
                    })}
                    onChange={(value) =>
                      onSetStat({ q, attribute }, value, cell?.index)
                    }
                  />
                </td>
              )
            })}
            <td className="text-right">
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('enemyResTable.removeRow', {
                  attribute: elementalData[attribute],
                })}
                onClick={() => onRemoveRow(rowIndices(cells))}
                className="size-11 text-muted-foreground lg:size-9"
              >
                <Trash2Icon />
              </Button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function ResCellInput({
  value: valueProp,
  onChange,
  ariaLabel,
}: {
  value: number | undefined
  onChange: (value: number | null) => void
  ariaLabel: string
}) {
  const propText = valueProp === undefined ? '' : valueProp.toString()
  const [text, setText] = useState(propText)
  const [prevProp, setPrevProp] = useState(valueProp)
  if (!Object.is(prevProp, valueProp)) {
    setPrevProp(valueProp)
    setText(propText)
  }

  const commit = () => {
    const trimmed = text.trim()
    if (trimmed === '') {
      if (valueProp !== undefined) {
        // Reset before notifying so a refused write or a promoted identical
        // duplicate stays synced with the stored value.
        setText(propText)
        onChange(null)
      } else {
        setText('')
      }
      return
    }
    const num = Number(trimmed.replace(',', '.'))
    if (!Number.isFinite(num)) {
      setText(propText)
      return
    }
    const normalized = Object.is(num, -0) ? 0 : num
    if (valueProp === undefined && normalized === 0) {
      setText('')
      return
    }
    if (normalized !== valueProp) {
      setText(propText)
      onChange(normalized)
    } else {
      setText(normalized.toString())
    }
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const val = event.target.value
    if (val.match(/[^0-9.,-]/)) return event.preventDefault()
    setText(val)
  }

  return (
    <div className="relative">
      <Input
        value={text}
        onChange={handleChange}
        onBlur={commit}
        onFocus={(event) => event.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          else if (e.key === 'Escape') setText(propText)
        }}
        placeholder="0"
        aria-label={ariaLabel}
        inputMode="text"
        autoComplete="off"
        className="h-11 pr-6 pl-1.5 text-right tabular-nums lg:h-9"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-muted-foreground"
      >
        %
      </span>
    </div>
  )
}
