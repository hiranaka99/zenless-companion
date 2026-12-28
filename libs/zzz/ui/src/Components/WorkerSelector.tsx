import { range } from '@zenless-companion/common/util'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@zenless-companion/zzz/kit/select'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

export function defaultWorkerCount() {
  const cores = navigator.hardwareConcurrency
  // Keep a core free for the UI and avoid excessive copies of the search data.
  return cores ? Math.min(8, Math.max(1, cores - 1)) : 2
}

export function WorkerSelector({
  numWorkers,
  setNumWorkers,
}: {
  numWorkers: number
  setNumWorkers: (w: number) => void
}) {
  const { t } = useTranslation('page_optimize')
  const [expanded, setExpanded] = useState(false)
  const maxWorkers = navigator.hardwareConcurrency || 8
  const Chevron = expanded ? ChevronUpIcon : ChevronDownIcon
  return (
    <>
      <Button
        variant="ghost"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className="max-md:min-h-11"
      >
        {t('advancedSettings')}
        <Chevron aria-hidden />
      </Button>
      {expanded && (
        <Select
          value={String(numWorkers)}
          onValueChange={(value) => setNumWorkers(Number(value))}
        >
          <SelectTrigger aria-label={t('workers')} className="max-md:min-h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" aria-label={t('workers')}>
            {range(1, maxWorkers).map((n) => (
              <SelectItem key={n} value={String(n)}>
                {t('worker', { count: n })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </>
  )
}
