import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@zenless-companion/zzz/kit/table'
import { upgradeItems } from '@zenless-companion/zzz/stats/upgrades'
import { cn } from 'cn'
import { CheckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { largestExpItem, type Material } from './costs'
import { isExp, materialRank, useMaterialName, useNumberFormat } from './names'

const rankColor = {
  S: 'bg-rank-s',
  A: 'bg-rank-a',
  B: 'bg-rank-b',
  C: 'bg-muted-foreground',
}

/** Without a known stock there is only a cost, and nothing to subtract. */
export function Materials({
  materials,
  caption,
  hasStock,
  compact = false,
}: {
  materials: Material[]
  caption: string
  hasStock: boolean
  /** Leaves out what the missing amount is made of. */
  compact?: boolean
}) {
  const { t } = useTranslation('page_plan')
  const number = useNumberFormat()
  const name = useMaterialName()
  return (
    <Table className="text-[0.9375rem]">
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-0 text-muted-foreground">
            {t('materials.material')}
          </TableHead>
          {!(compact && hasStock) && (
            <TableHead className="text-right text-muted-foreground last:pr-0">
              {t('materials.needed')}
            </TableHead>
          )}
          {hasStock && !compact && (
            <TableHead className="text-right text-muted-foreground max-sm:hidden">
              {t('materials.owned')}
            </TableHead>
          )}
          {hasStock && (
            <TableHead className="pr-0 text-right text-muted-foreground">
              {t('materials.missing')}
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {materials.map(({ id, needed, owned, missing }) => {
          const rank = materialRank(id)
          const amount = hasStock ? missing : needed
          return (
            <TableRow key={id} className="hover:bg-transparent">
              <TableCell className="py-2.5 pl-0 align-baseline whitespace-normal">
                <div className="flex items-baseline gap-2.5">
                  <span
                    aria-hidden
                    className={cn(
                      'size-2 shrink-0 rounded-full',
                      rank && rankColor[rank]
                    )}
                  />
                  <div>
                    {name(id)}
                    {isExp(id) && amount > 0 && (
                      <div className="text-muted-foreground text-sm">
                        {t('materials.asItem', {
                          items: number(
                            Math.ceil(amount / largestExpItem[id].exp)
                          ),
                          name: upgradeItems[largestExpItem[id].id].name,
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </TableCell>
              {!(compact && hasStock) && (
                <TableCell className="text-right align-baseline last:pr-0">
                  {number(needed)}
                </TableCell>
              )}
              {hasStock && !compact && (
                <TableCell className="text-right align-baseline text-muted-foreground max-sm:hidden">
                  {number(owned)}
                </TableCell>
              )}
              {hasStock && (
                <TableCell className="pr-0 text-right align-baseline">
                  {missing ? (
                    <span className="font-semibold text-heading">
                      {number(missing)}
                    </span>
                  ) : (
                    <span className="text-positive">
                      <CheckIcon
                        aria-hidden
                        className="mr-1 inline size-4 align-[-0.125em]"
                      />
                      {t('materials.enough')}
                    </span>
                  )}
                </TableCell>
              )}
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
