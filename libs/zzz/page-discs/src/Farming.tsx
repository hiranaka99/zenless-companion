import { useDataEntryBase } from '@zenless-companion/common/database-ui'
import { characterSelections } from '@zenless-companion/zzz/assets/characters'
import { discDefIcon } from '@zenless-companion/zzz/assets/discs'
import {
  allCharacterKeys,
  allDiscSlotKeys,
  type CharacterKey,
  type DiscSlotKey,
} from '@zenless-companion/zzz/consts'
import {
  discLocationVersion,
  useDatabaseContext,
} from '@zenless-companion/zzz/db-ui'
import { getListFormat } from '@zenless-companion/zzz/i18n/formatters'
import { Button } from '@zenless-companion/zzz/kit/button'
import {
  getRecommendedDiscs,
  recommendedMainStats,
} from '@zenless-companion/zzz/stats/recommended-discs'
import { CharacterSingleSelectionModal } from '@zenless-companion/zzz/ui/character'
import { discStatName } from '@zenless-companion/zzz/ui/disc'
import { useDiscWatches } from '@zenless-companion/zzz/ui/disc-advice'
import { ArrowDownIcon, ArrowUpIcon, PlusIcon } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FarmingSets } from './FarmingSets'
import { GoalWatch } from './GoalWatch'
import {
  GuideFilters,
  type GuideProfile,
  HuntExample,
  useGuide,
} from './GuideFilters'
import { KeepRules } from './KeepRules'
import { TrialSubstats } from './TrialSubstats'

export function Farming() {
  const { t } = useTranslation(['disc', 'charNames_gen', 'discNames_gen'])
  const { database } = useDatabaseContext()
  const { manual, ignoredGoals, rules } = useDataEntryBase(database.discFarming)
  const { goals } = useDataEntryBase(database.optimizationGoals)
  const { agents: watched, goals: active } = useDiscWatches()
  const {
    agents,
    hunt,
    requested,
    preview,
    stages,
    slot,
    matches,
    unavailable,
    warning,
  } = useGuide(rules)
  const selected = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (
      (hunt || requested) &&
      !(document.activeElement instanceof HTMLSelectElement)
    )
      selected.current?.focus()
  }, [hunt, requested, preview])
  function watch(agent: CharacterKey) {
    database.discFarming.set({ manual: [...manual, agent] })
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

  function renderProfile(profile: GuideProfile) {
    const { agent } = profile
    const index = manual.indexOf(agent)
    const goal = active.get(agent)
    const name = t(`charNames_gen:${agent}`)
    const add = t(agent === preview ? 'farming.watch' : 'goalWatch.manual')
    const remove = t(goal ? 'goalWatch.removeManual' : 'farming.remove')
    return (
      <section
        key={agent}
        aria-label={name}
        ref={!hunt && agent === requested ? selected : undefined}
        tabIndex={-1}
        className="scroll-mt-24 rounded-lg border p-4 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex flex-wrap items-center gap-2">
          {index >= 0 && (
            <span className="text-muted-foreground tabular-nums">
              {index + 1}
            </span>
          )}
          <img src={characterSelections[agent]} alt="" className="size-10" />
          <h3 className="font-display text-2xl text-heading">{name}</h3>
          {index < 0 ? (
            <Button
              variant="outline"
              aria-label={`${add} · ${name}`}
              className="ml-auto max-md:h-11 pointer-coarse:h-11"
              onClick={() => watch(agent)}
            >
              {add}
            </Button>
          ) : (
            <div className="ml-auto flex flex-wrap items-center gap-1">
              {manual.length > 1 && (
                <>
                  <Button
                    variant="outline"
                    aria-label={t('farming.moveUp', { name })}
                    aria-disabled={index === 0}
                    className="aria-disabled:opacity-50 max-md:h-11 pointer-coarse:h-11"
                    onClick={(e) => move(index, index - 1, e.currentTarget)}
                  >
                    <ArrowUpIcon />
                    {t('farming.up')}
                  </Button>
                  <Button
                    variant="outline"
                    aria-label={t('farming.moveDown', { name })}
                    aria-disabled={index === manual.length - 1}
                    className="aria-disabled:opacity-50 max-md:h-11 pointer-coarse:h-11"
                    onClick={(e) => move(index, index + 1, e.currentTarget)}
                  >
                    <ArrowDownIcon />
                    {t('farming.down')}
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                aria-label={`${remove} · ${name}`}
                className="max-md:h-11 pointer-coarse:h-11"
                onClick={() => {
                  focusAfterEdit.current =
                    agent === requested ? null : addButton.current
                  database.discFarming.set({
                    manual: manual.filter((key) => key !== agent),
                  })
                }}
              >
                {remove}
              </Button>
            </div>
          )}
        </div>
        {goal && <GoalWatch goal={goal} />}
        {(profile.sets.length > 0 ||
          profile.planSets.length > 0 ||
          profile.issues.length > 0 ||
          !profile.rules.length) && (
          <Recommendations {...profile} slot={slot} />
        )}
        {agent !== preview && <KeepRules agent={agent} rules={profile.rules} />}
      </section>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-3xl text-heading">
          {t(watched.length ? 'farming.watchlist' : 'farming.empty')}
        </h2>
        <Button
          ref={addButton}
          className="max-md:h-11 pointer-coarse:h-11"
          disabled={manual.length === allCharacterKeys.length}
          onClick={() => setAdding(true)}
        >
          <PlusIcon /> {t('farming.add')}
        </Button>
      </div>
      {agents.length > 0 && (
        <p className="text-muted-foreground text-sm">
          {t('farming.source', { version: discLocationVersion })}
        </p>
      )}
      {goals.length > 0 && (
        <fieldset>
          <legend className="font-medium">{t('goalWatch.title')}</legend>
          <div className="flex flex-wrap gap-x-4">
            {goals.map(({ agent }) => (
              <label key={agent} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={t('goalWatch.toggle', {
                    name: t(`charNames_gen:${agent}`),
                  })}
                  className="size-4 accent-primary"
                  checked={active.has(agent)}
                  onChange={(event) =>
                    database.discFarming.set({
                      ignoredGoals: event.target.checked
                        ? ignoredGoals.filter((key) => key !== agent)
                        : [...ignoredGoals, agent],
                    })
                  }
                />
                {t(`charNames_gen:${agent}`)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <CharacterSingleSelectionModal
        title={t('farming.add')}
        show={adding}
        onHide={() => setAdding(false)}
        characterFilter={(key) => !manual.includes(key)}
        onSelect={(agent) => {
          setAdding(false)
          if (agent) watch(agent)
        }}
      />
      <HuntExample goals={goals} ref={hunt ? selected : undefined} />
      {agents.length > 0 && <GuideFilters agents={agents} stages={stages} />}
      {warning && <p role="status">{warning}</p>}
      {agents.length > 0 && !matches.length && !unavailable.length && (
        <p role="status">{t('farming.noMatches')}</p>
      )}
      {matches.map(renderProfile)}
      {unavailable.length > 0 && (
        <section className="space-y-3" aria-label={t('farming.unavailable')}>
          <h2 className="font-display text-3xl text-heading">
            {t('farming.unavailable')}
          </h2>
          {unavailable.map(renderProfile)}
        </section>
      )}
    </div>
  )
}

function Recommendations({
  agent,
  sets,
  planSets,
  issues,
  stageName,
  slot,
}: GuideProfile & { slot?: DiscSlotKey }) {
  const { t, i18n } = useTranslation('disc')
  const picks = getRecommendedDiscs(agent)
  const mains = slot && recommendedMainStats(picks, slot).stats
  const list = getListFormat(i18n.resolvedLanguage, { type: 'unit' })
  const missing = t('farming.missing')
  const others = sets.filter((key) => !planSets.includes(key))
  const setRows = [
    planSets.length > 0 && { label: t('farming.planSets'), keys: planSets },
    (others.length > 0 || (!planSets.length && !issues.length)) && {
      label: t(
        planSets.length ? 'farming.otherSets' : 'autocompleteLabels.sets'
      ),
      keys: others,
    },
  ].filter((row) => !!row)
  return (
    <dl className="mt-3 grid gap-3 sm:grid-cols-3">
      {setRows.map(({ label, keys }, index) => (
        <div key={label} className="sm:col-span-3">
          <dt className="text-muted-foreground text-sm">
            {label}
            {index === 0 && stageName && <> · {stageName}</>}
          </dt>
          <dd className="mt-1">
            {keys.length ? <FarmingSets sets={keys} /> : missing}
          </dd>
        </div>
      ))}
      {issues.length > 0 && (
        <div className="sm:col-span-3">
          <dt className="text-sm text-muted-foreground">
            {t('farming.unavailable')}
          </dt>
          {issues.map(({ key, message }) => (
            <dd
              key={key}
              className="mt-1 flex items-center gap-2 wrap-anywhere"
            >
              <img src={discDefIcon(key)} alt="" className="size-8 shrink-0" />
              {message}
            </dd>
          ))}
        </div>
      )}
      {(slot ? [slot] : allDiscSlotKeys).map((slotKey) => {
        const { fixed, stats } = recommendedMainStats(picks, slotKey)
        if (fixed) return null
        return (
          <div key={slotKey}>
            <dt className="text-muted-foreground text-sm">
              {t('slotName', { slotKey })} · {t('mainStat')}
            </dt>
            <dd>{list.format(stats.map(discStatName)) || missing}</dd>
          </div>
        )
      })}
      <div className="sm:col-span-3">
        <dt className="text-muted-foreground text-sm">
          {t('farming.rolls.title')}
        </dt>
        <dd>
          <TrialSubstats
            agent={agent}
            main={mains?.length === 1 ? mains[0] : undefined}
          />
        </dd>
      </div>
    </dl>
  )
}
