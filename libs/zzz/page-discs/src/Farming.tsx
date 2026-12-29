import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { characterCircles } from '@zenless-companion/zzz/assets/characters'
import {
  allCharacterKeys,
  allDiscSlotKeys,
  type CharacterKey,
  discSlotToMainStatKeys,
  isCharacterKey,
} from '@zenless-companion/zzz/consts'
import { useDatabaseContext } from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import { getRecommendedDiscs } from '@zenless-companion/zzz/stats/recommended-discs'
import { CharacterSingleSelectionModal } from '@zenless-companion/zzz/ui/character'
import { discStatName } from '@zenless-companion/zzz/ui/disc'
import { ArrowDownIcon, ArrowUpIcon, PlusIcon } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

export function Farming() {
  const { t } = useTranslation(['disc', 'charNames_gen'])
  const { database } = useDatabaseContext()
  const { manual } = useDataEntryBase(database.discFarming)
  const [params] = useSearchParams()
  const requested = params.get('agent')
  const preview =
    isCharacterKey(requested) && !manual.includes(requested)
      ? requested
      : undefined
  const selected = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (requested) selected.current?.focus()
  }, [requested, preview])
  function watch(agent: CharacterKey | null) {
    if (agent) database.discFarming.set({ manual: [...manual, agent] })
  }
  const [adding, setAdding] = useState(false)
  const addButton = useRef<HTMLButtonElement>(null)
  const focusAfterEdit = useRef<HTMLButtonElement | null>(null)
  useLayoutEffect(() => {
    focusAfterEdit.current?.focus()
    focusAfterEdit.current = null
  }, [manual])

  function move(index: number, to: number, button: HTMLButtonElement) {
    if (to < 0 || to >= manual.length) return
    const next = [...manual]
    next.splice(to, 0, ...next.splice(index, 1))
    focusAfterEdit.current = button
    database.discFarming.set({ manual: next })
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-3xl text-heading">
          {t(manual.length ? 'farming.watchlist' : 'farming.empty')}
        </h2>
        <Button
          ref={addButton}
          className="pointer-coarse:h-11"
          disabled={manual.length === allCharacterKeys.length}
          onClick={() => setAdding(true)}
        >
          <PlusIcon /> {t('farming.add')}
        </Button>
      </div>
      {!manual.length && (
        <p className="text-muted-foreground">{t('farming.intro')}</p>
      )}
      <CharacterSingleSelectionModal
        title={t('farming.add')}
        show={adding}
        onHide={() => setAdding(false)}
        characterFilter={(key) => !manual.includes(key)}
        onSelect={watch}
      />
      {(preview ? [preview, ...manual] : manual).map((agent) => {
        const index = manual.indexOf(agent)
        const name = t(`charNames_gen:${agent}`)
        return (
          <section
            key={agent}
            aria-label={name}
            ref={agent === requested ? selected : undefined}
            tabIndex={-1}
            className="scroll-mt-24 rounded-lg border p-4 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex flex-wrap items-center gap-2">
              {index >= 0 && (
                <span className="text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
              )}
              <img src={characterCircles[agent]} alt="" className="size-10" />
              <h3 className="font-display text-2xl text-heading">{name}</h3>
              {agent === preview ? (
                <Button
                  className="ml-auto pointer-coarse:h-11"
                  onClick={() => watch(agent)}
                >
                  {t('farming.watch', { name })}
                </Button>
              ) : (
                <div className="ml-auto flex flex-wrap items-center gap-1">
                  {manual.length > 1 && (
                    <>
                      <Button
                        variant="outline"
                        aria-label={t('farming.moveUp', { name })}
                        aria-disabled={index === 0}
                        className="aria-disabled:opacity-50 pointer-coarse:h-11"
                        onClick={(e) => move(index, index - 1, e.currentTarget)}
                      >
                        <ArrowUpIcon />
                        {t('farming.up')}
                      </Button>
                      <Button
                        variant="outline"
                        aria-label={t('farming.moveDown', { name })}
                        aria-disabled={index === manual.length - 1}
                        className="aria-disabled:opacity-50 pointer-coarse:h-11"
                        onClick={(e) => move(index, index + 1, e.currentTarget)}
                      >
                        <ArrowDownIcon />
                        {t('farming.down')}
                      </Button>
                    </>
                  )}
                  <Button
                    variant="ghost"
                    aria-label={t('farming.stop', { name })}
                    className="pointer-coarse:h-11"
                    onClick={() => {
                      focusAfterEdit.current =
                        agent === requested ? null : addButton.current
                      database.discFarming.set({
                        manual: manual.filter((key) => key !== agent),
                      })
                    }}
                  >
                    {t('farming.remove')}
                  </Button>
                </div>
              )}
            </div>
            <Recommendations agent={agent} />
          </section>
        )
      })}
    </div>
  )
}

function Recommendations({ agent }: { agent: CharacterKey }) {
  const { t, i18n } = useTranslation(['disc', 'discNames_gen'])
  const picks = getRecommendedDiscs(agent)
  const list = getListFormat(i18n.resolvedLanguage, { type: 'unit' })
  const missing = t('farming.missing')
  return (
    <>
      <p className="mt-2 text-muted-foreground text-sm">
        {t('farming.source')}
      </p>
      <dl className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-3">
          <dt className="text-muted-foreground text-sm">
            {t('autocompleteLabels.sets')}
          </dt>
          <dd>
            {list.format(picks.sets.map((key) => t(`discNames_gen:${key}`))) ||
              missing}
          </dd>
        </div>
        {allDiscSlotKeys.map((slotKey) => {
          const fixed = slotKey === '1' || slotKey === '2' || slotKey === '3'
          const stats = fixed
            ? discSlotToMainStatKeys[slotKey]
            : picks[`slot${slotKey}`]
          return (
            <div key={slotKey}>
              <dt className="text-muted-foreground text-sm">
                {t('slotName', { slotKey })} ·{' '}
                {fixed ? t('farming.fixed') : t('mainStat')}
              </dt>
              <dd>{list.format(stats.map(discStatName)) || missing}</dd>
            </div>
          )
        })}
      </dl>
    </>
  )
}
