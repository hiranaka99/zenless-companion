import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import type { CharacterKey } from '@zenless-companion/zzz/consts'
import type { DiscReview } from '@zenless-companion/zzz/db'
import { useDatabaseContext, useDisc } from '@zenless-companion/zzz/db-ui'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@zenless-companion/zzz/kit/dialog'
import { Skeleton } from '@zenless-companion/zzz/kit/skeleton'
import {
  type DiscAdviceSetup,
  useDiscComparisons,
} from '@zenless-companion/zzz/ui/disc-advice'
import {
  createContext,
  lazy,
  type ReactNode,
  Suspense,
  useContext,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

const Comparison = lazy(() =>
  import('@zenless-companion/zzz/page-optimize/goal-search').then(
    ({ PinnedComparison }) => ({ default: PinnedComparison })
  )
)

type Selection = {
  row: DiscReview
  setup: DiscAdviceSetup
  maximum?: boolean
  trigger: HTMLButtonElement
}
const OpenPin = createContext<(pin: Selection) => void>(() => {})

// Keep the dialog outside the list. A removed or filtered row can disappear
// while its comparison is open.
export function PinProvider({
  farming,
  children,
}: {
  farming: boolean
  children: ReactNode
}) {
  const [pin, setPin] = useState<Selection>()
  const { t } = useTranslation(['disc', 'charNames_gen'])
  return (
    <OpenPin.Provider value={setPin}>
      {children}
      {pin && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setPin(undefined)
          }}
        >
          <DialogContent
            className="max-h-[90dvh] overflow-y-auto p-4 sm:max-w-5xl"
            showCloseButton={false}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              pin.trigger.focus({ preventScroll: true })
            }}
          >
            <DialogTitle>
              {t('pin.title', { agent: t(`charNames_gen:${pin.setup.agent}`) })}
            </DialogTitle>
            <DialogDescription>
              {t(pin.maximum ? 'combinations.preview' : 'pin.preview')}
            </DialogDescription>
            <Suspense
              fallback={
                <div role="status" className="space-y-3">
                  <span className="sr-only">{t('pin.running')}</span>
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-5 w-1/2" />
                  <Skeleton className="h-24 w-full" />
                </div>
              }
            >
              <CurrentPin {...pin} />
            </Suspense>
            <DialogClose asChild>
              <Button
                variant="outline"
                className="justify-self-start max-md:h-11"
              >
                {t(farming ? 'pin.farming' : 'pin.review')}
              </Button>
            </DialogClose>
          </DialogContent>
        </Dialog>
      )}
    </OpenPin.Provider>
  )
}

export function TryInOptimize({
  row,
  agent,
  maximum,
}: {
  maximum?: boolean
  row: DiscReview
  agent: CharacterKey
}) {
  const open = useContext(OpenPin)
  const { t } = useTranslation(['disc', 'charNames_gen'])
  const work = useDiscComparisons(agent)
  if (!work?.calculation) return null
  return (
    <button
      type="button"
      className="text-primary underline max-md:min-h-11 pointer-coarse:min-h-11"
      onClick={(event) =>
        open({ row, maximum, setup: work.setup, trigger: event.currentTarget })
      }
    >
      {t(maximum ? 'combinations.open' : 'pin.open', {
        agent: t(`charNames_gen:${agent}`),
      })}
    </button>
  )
}

function CurrentPin({ row, setup, maximum }: Selection) {
  const { t } = useTranslation('disc')
  const { database } = useDatabaseContext()
  const { rows } = useDataEntryBase(database.discReviews)
  const disc = useDisc(row.id)
  const work = useDiscComparisons(setup.agent)
  const key = database.discReviews.copyKey(row)
  if (!disc || !rows.some((item) => database.discReviews.copyKey(item) === key))
    return <p role="status">{t('pin.removed')}</p>
  if (work?.setup !== setup || !work.calculation)
    return <p role="status">{t('pin.setup')}</p>
  return (
    <Comparison
      maximum={maximum}
      disc={disc}
      setup={setup}
      calculation={work.calculation}
    />
  )
}
