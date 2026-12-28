import {
  CalcContext,
  Modal,
  TagContext,
} from '@zenless-companion/game-opt/formula-ui'
import type { BaseRead } from '@zenless-companion/pando/engine'
import { Tabs } from 'radix-ui'
import { useContext, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CompareCalcContext, FormulaTextCacheContext } from '../context'
import { FormulaDetails, type FormulaResult } from './FormulaDetails'

const contentClass =
  'overflow-y-auto border-t px-4 py-3 [overflow-wrap:anywhere]'

/**
 * The formula of a value, in a dialog that stays open. While builds are being
 * compared, it switches between the formulas of the value in both.
 */
export function FormulaPanel({
  onClose,
  onDebug,
  computed,
  fieldRead,
}: {
  onClose: () => void
  /** Opens the debug view on top of the panel, where that view is available. */
  onDebug?: () => void
  computed: FormulaResult
  /** The read behind `computed`, to work it out for the other build */
  fieldRead: BaseRead
}) {
  const { t } = useTranslation('ui')
  const calc = useContext(CalcContext)
  const formulaTextCache = useContext(FormulaTextCacheContext)
  const tag = useContext(TagContext)
  const compare = useContext(CompareCalcContext)
  const [tab, setTab] = useState('current')
  const panelId = useId()
  const other = useMemo(
    () =>
      compare && tab === 'other'
        ? {
            calc: compare.calc,
            computed: compare.calc.withTag(tag).compute(fieldRead),
            // The cache in context holds formulas of the other calculator.
            formulaTextCache: new Map(),
          }
        : undefined,
    [compare, tab, tag, fieldRead]
  )
  const shown = other ?? { calc, computed, formulaTextCache }
  const details = (
    <CalcContext.Provider value={shown.calc}>
      <FormulaTextCacheContext.Provider value={shown.formulaTextCache}>
        {other && !compare!.has(fieldRead.tag) ? (
          t('notInBuild')
        ) : (
          <FormulaDetails computed={shown.computed} expandable />
        )}
      </FormulaTextCacheContext.Provider>
    </CalcContext.Provider>
  )
  return (
    <Modal
      title={t('formulaDetails')}
      onClose={onClose}
      footer={
        onDebug && (
          <button
            type="button"
            className="min-h-9 rounded-md px-3 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            onClick={onDebug}
          >
            {t('openDebugView')}
          </button>
        )
      }
    >
      {compare ? (
        <Tabs.Root
          value={tab}
          onValueChange={setTab}
          className="flex min-h-0 flex-col"
        >
          <Tabs.List aria-label={t('compareBuilds')} className="flex">
            {(['current', 'other'] as const).map((value) => (
              <Tabs.Trigger
                key={value}
                value={value}
                aria-controls={panelId}
                // A click from assistive technology presses no mouse button.
                onClick={() => setTab(value)}
                className="min-h-11 flex-1 border-transparent border-b-2 px-3 text-muted-foreground text-sm outline-none hover:text-heading focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[state=active]:border-heading data-[state=active]:font-semibold data-[state=active]:text-heading"
              >
                {value === 'other' ? compare.name : compare.currentName}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          {/* Both builds share this element, so a row opened in one stays open
              in the other. */}
          <Tabs.Content id={panelId} value={tab} className={contentClass}>
            {details}
          </Tabs.Content>
        </Tabs.Root>
      ) : (
        <div className={contentClass}>{details}</div>
      )}
    </Modal>
  )
}
