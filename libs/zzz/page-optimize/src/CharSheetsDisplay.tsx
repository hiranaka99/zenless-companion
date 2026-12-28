import { CalcContext } from '@zenless-companion/game-opt/formula-ui'
import { FormulaTextCacheContext } from '@zenless-companion/game-opt/sheet-ui'
import { useCharacterContext } from '@zenless-companion/zzz/db-ui'
import type { IncompleteCharSheet } from '@zenless-companion/zzz/formula-ui'
import {
  CharMechanicsGroupedDisplay,
  incompleteCharSheets,
  incompleteSheetIssueUrl,
  incompleteSheetLabel,
} from '@zenless-companion/zzz/formula-ui'
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@zenless-companion/zzz/kit/alert'
import { TriangleAlertIcon } from 'lucide-react'
import { Fragment, memo, useContext, useDeferredValue } from 'react'

export function CharSheetSection() {
  const { key: characterKey } = useCharacterContext()!
  const calc = useDeferredValue(useContext(CalcContext))
  const cache = useDeferredValue(useContext(FormulaTextCacheContext))
  const incomplete = incompleteCharSheets[characterKey]
  return (
    <div className="space-y-4">
      {incomplete && <IncompleteSheetAlert incomplete={incomplete} />}
      <CalcContext.Provider value={calc}>
        <FormulaTextCacheContext.Provider value={cache}>
          <DeferredMechanics charKey={characterKey} />
        </FormulaTextCacheContext.Provider>
      </CalcContext.Provider>
    </div>
  )
}

const DeferredMechanics = memo(CharMechanicsGroupedDisplay)

// TODO: translation
function IncompleteSheetAlert({
  incomplete: { note, issues },
}: {
  incomplete: IncompleteCharSheet
}) {
  return (
    <Alert>
      <TriangleAlertIcon className="text-destructive!" />
      <AlertTitle className="line-clamp-none">
        {incompleteSheetLabel}
      </AlertTitle>
      <AlertDescription className="block text-foreground">
        {note}{' '}
        {issues.length ? (
          <>
            Tracked in{' '}
            {issues.map((issue, index) => (
              <Fragment key={issue}>
                {index > 0 && ', '}
                <a
                  className="text-primary underline underline-offset-4"
                  href={incompleteSheetIssueUrl(issue)}
                  target="_blank"
                  rel="noreferrer"
                >
                  #{issue}
                </a>
              </Fragment>
            ))}
            .
          </>
        ) : (
          'No GitHub issue yet.'
        )}
      </AlertDescription>
    </Alert>
  )
}
