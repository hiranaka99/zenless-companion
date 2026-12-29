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
import { CheckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { largestExpItem, type Material } from './costs'
import { materialIcon } from './materialIcon'
import { isExp, useMaterialName, useNumberFormat } from './names'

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
    <Table className="text-[0.9375rem] max-[22rem]:text-sm">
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
          const amount = hasStock ? missing : needed
          return (
            <TableRow key={id} className="hover:bg-transparent">
              <TableCell className="py-1 pl-0 whitespace-normal">
                <div className="flex items-center gap-2 max-[22rem]:gap-1">
                  <img
                    src={materialIcon(id)}
                    alt=""
                    className="size-8 shrink-0 object-contain max-[22rem]:size-6"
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
                <TableCell className="text-right last:pr-0">
                  {number(needed)}
                </TableCell>
              )}
              {hasStock && !compact && (
                <TableCell className="text-right text-muted-foreground max-sm:hidden">
                  {number(owned)}
                </TableCell>
              )}
              {hasStock && (
                <TableCell className="pr-0 text-right">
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
